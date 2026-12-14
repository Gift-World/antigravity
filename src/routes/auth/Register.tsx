// src/routes/auth/Register.tsx
import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAppStore } from '@/lib/store';
import { supabaseService } from '@/lib/supabaseService';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { AntigravityLogo } from '@/components/ui/AntigravityLogo';
import { ArrowRight, Building, Mail, Lock, User } from 'lucide-react';

export const Register: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAttendee = searchParams.get('type') === 'attendee';
  const [orgName, setOrgName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    setErrorMessage('');
    const result = await supabaseService.signUp(email, password, fullName, isAttendee ? undefined : orgName, isAttendee ? 'attendee' : 'organiser');

    setIsLoading(false);
    if (!result.success) {
      setErrorMessage(result.error || 'We could not create your account. Please try again.');
      return;
    }
    setNotice('Check your email to confirm your account, then sign in.');
    window.setTimeout(() => navigate(isAttendee ? '/login?next=/app' : '/login'), 2500);
  };

  return (
    <div className="min-h-screen bg-ag-black flex items-center justify-center p-4 selection:bg-ag-blue/30 selection:text-ag-green font-sans">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <AntigravityLogo size="md" />
          </Link>
          <p className="text-xs text-ag-text-secondary font-mono">
            {isAttendee ? 'Create your guest account' : 'Register Event Promotion Organization'}
          </p>
        </div>

        {/* Register Card */}
        <Card className="p-6 space-y-4">
          <form onSubmit={handleRegister} className="space-y-4">
            {!isAttendee && (
              <Input
                label="Organization Name"
                placeholder="e.g. Pulse Events Kenya"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                leftIcon={<Building className="w-4 h-4" />}
                required
              />
            )}

            <Input
              label={isAttendee ? 'Full Name' : 'Admin Full Name'}
              placeholder="e.g. Brian Ochieng"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              leftIcon={<User className="w-4 h-4" />}
              required
            />

            <Input
              label="Corporate Email"
              type="email"
              placeholder="admin@pulseevents.co.ke"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              required
            />

            <Input
              label="Password"
              type="password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
              required
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              className="w-full text-sm font-bold mt-2 shadow-lg shadow-ag-blue/20"
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              {isAttendee ? 'Create Account' : 'Create Organization Account'}
            </Button>
            {notice && <div className="rounded-lg border border-ag-green/30 bg-ag-green-dim px-3 py-2 text-xs text-ag-green">{notice}</div>}
            {errorMessage && <div className="rounded-lg border border-ag-red/30 bg-ag-red-dim px-3 py-2 text-xs text-ag-red">{errorMessage}</div>}
          </form>
        </Card>

        {/* Footer */}
        <div className="text-center text-xs text-ag-text-muted font-mono">
          <span>Already registered? </span>
          <Link to="/login" className="text-ag-blue hover:underline">
            Sign In Here
          </Link>
        </div>
      </div>
    </div>
  );
};
