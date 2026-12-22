import { useEffect, useRef } from 'react';
import { usePageState } from '@/os/hooks/usePageState';

/** Validate only on input. Restoring a modal or changing its props must never submit it. */
export function usePaymentPin(visible: boolean, expected: string, onSuccess: () => void, prefix = '') {
  const [password, setPassword] = usePageState(prefix + 'password', '');
  const [failedInput, setFailedInput] = usePageState<string | undefined>(prefix + 'failedInput', undefined);
  const submitted = useRef(false);

  useEffect(() => {
    if (!visible) {
      setPassword('');
      setFailedInput(undefined);
      submitted.current = false;
    }
  }, [visible, setPassword, setFailedInput]);

  const input = (digits: string) => {
    if (!visible || submitted.current || !/^[0-9]{0,6}$/.test(digits)) return;
    if (digits.length === 6 && digits !== expected) {
      setPassword('');
      setFailedInput(digits);
      return;
    }
    setFailedInput(undefined);
    setPassword(digits);
    if (digits.length === 6) {
      submitted.current = true;
      onSuccess();
    }
  };

  return {
    password, error: !!failedInput, input,
    handleNumberClick: (digit: string) => input(password + digit),
    handleDelete: () => { if (password) input(password.slice(0, -1)); },
  };
}
