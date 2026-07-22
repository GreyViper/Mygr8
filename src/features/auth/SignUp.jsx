import { useState } from 'react';
import { useAuth } from './useAuth';

export default function SignUp() {
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    signUp(email, password);
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="signup-email">Email</label>
      <input id="signup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="signup-password">Password</label>
      <input id="signup-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit">Sign up</button>
    </form>
  );
}
