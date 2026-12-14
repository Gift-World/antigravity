-- ==========================================================================
-- M-PESA SETTLEMENT
--
-- The mpesa-stk-push edge function creates a payment_intent with the price
-- taken from the database (never from the browser). Safaricom's callback is
-- settled here, atomically and idempotently: one receipt = one ticket or one
-- wallet credit, and an underpayment is never honoured.
-- Only the service role (edge functions) may call these.
-- ==========================================================================

-- Server-side price lookup for a tier, plus how many are still available
-- (counting tickets already issued and payments in flight).
CREATE OR REPLACE FUNCTION public.ticket_tier_quote(p_event_id UUID, p_tier TEXT)
RETURNS TABLE (price NUMERIC, remaining INTEGER)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (tier ->> 'price')::NUMERIC AS price,
         CASE WHEN tier ? 'quantity' THEN
           (tier ->> 'quantity')::INT
           - (SELECT count(*) FROM public.tickets t
               WHERE t.event_id = p_event_id AND t.tier = p_tier AND t.status IN ('valid', 'scanned'))::INT
           - (SELECT count(*) FROM public.payment_intents pi
               WHERE pi.event_id = p_event_id AND pi.tier = p_tier AND pi.purpose = 'ticket'
                 AND pi.status = 'pending' AND pi.created_at > now() - interval '3 minutes')::INT
         ELSE 2147483647 END AS remaining
  FROM public.events e, jsonb_array_elements(COALESCE(e.ticket_tiers, '[]'::jsonb)) tier
  WHERE e.id = p_event_id AND e.status IN ('published', 'live') AND tier ->> 'name' = p_tier
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.complete_payment_intent(
  p_checkout_id TEXT,
  p_success BOOLEAN,
  p_receipt TEXT,
  p_amount NUMERIC,
  p_phone TEXT,
  p_result_desc TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  intent public.payment_intents%ROWTYPE;
  new_ticket UUID;
  wallet UUID;
BEGIN
  SELECT * INTO intent FROM public.payment_intents
   WHERE checkout_request_id = p_checkout_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unknown_checkout');
  END IF;
  IF intent.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', intent.status);
  END IF;

  IF NOT p_success THEN
    UPDATE public.payment_intents
       SET status = CASE WHEN p_result_desc ILIKE '%cancel%' THEN 'cancelled' ELSE 'failed' END,
           result_desc = left(p_result_desc, 300), completed_at = now()
     WHERE id = intent.id;
    RETURN jsonb_build_object('ok', true, 'status', 'failed');
  END IF;

  IF p_amount IS NULL OR p_amount < intent.amount THEN
    UPDATE public.payment_intents
       SET status = 'failed', mpesa_receipt = p_receipt,
           result_desc = format('Amount mismatch: paid %s, expected %s', p_amount, intent.amount),
           completed_at = now()
     WHERE id = intent.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'amount_mismatch');
  END IF;

  IF intent.purpose = 'ticket' THEN
    INSERT INTO public.tickets (event_id, attendee_id, tier, price, qr_code_hash, mpesa_transaction_id)
    VALUES (intent.event_id, intent.user_id, intent.tier, intent.amount, 'pending', p_receipt)
    RETURNING id INTO new_ticket;
  ELSE
    INSERT INTO public.cashless_wallets (user_id, event_id, balance, mpesa_phone)
    VALUES (intent.user_id, intent.event_id, intent.amount, p_phone)
    ON CONFLICT (user_id, event_id) DO UPDATE
      SET balance = public.cashless_wallets.balance + EXCLUDED.balance, updated_at = now()
    RETURNING id INTO wallet;
    INSERT INTO public.transactions (wallet_id, event_id, amount, transaction_type, description, mpesa_reference)
    VALUES (wallet, intent.event_id, intent.amount, 'topup', 'M-Pesa top-up', p_receipt);
  END IF;

  UPDATE public.payment_intents
     SET status = 'paid', mpesa_receipt = p_receipt, ticket_id = new_ticket,
         result_desc = left(p_result_desc, 300), completed_at = now()
   WHERE id = intent.id;

  RETURN jsonb_build_object('ok', true, 'status', 'paid', 'ticket_id', new_ticket, 'wallet_id', wallet);
END $$;

REVOKE ALL ON FUNCTION public.ticket_tier_quote(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_payment_intent(TEXT, BOOLEAN, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ticket_tier_quote(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_payment_intent(TEXT, BOOLEAN, TEXT, NUMERIC, TEXT, TEXT) TO service_role;
