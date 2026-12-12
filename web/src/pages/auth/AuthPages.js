import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Field from '../../components/forms/Field';
import { useAuth } from '../../contexts/AuthContext';
import { authApi, catalogApi } from '../../services/endpoints';
import { validators } from '../../utils/format';

const landing = (user, from) => from || (user.role === 'ADMIN' ? '/admin' : '/');

function useForm(initial, validate) {
  const [values, setValues] = useState(initial); const [errors, setErrors] = useState({}); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const bind = (name) => ({ value: values[name], error: errors[name], onChange: (e) => { setValues((v) => ({ ...v, [name]: e.target.value })); if (errors[name]) setErrors((x) => ({ ...x, [name]: '' })); } });
  const submit = (fn) => async (e) => {
    e.preventDefault(); const v = validate(values); setErrors(v); setError('');
    if (Object.values(v).some(Boolean)) return;
    setBusy(true); try { await fn(values); } catch (ex) { setError(ex.message); if (ex.fieldErrors) setErrors((x) => ({ ...x, ...ex.fieldErrors })); } finally { setBusy(false); }
  };
  return { values, bind, submit, error, busy, setError };
}

export function Login() {
  const { login } = useAuth(); const nav = useNavigate(); const loc = useLocation();
  const f = useForm({ email: '', password: '' }, (v) => ({ email: validators.email(v.email), password: validators.required(v.password, 'Password') }));
  return (
    <div className="container"><div className="auth-wrap card pad tactile">
      <h1 style={{ fontSize: '2rem' }}>Welcome back</h1><p className="muted">Sign in to book, order and manage your activity.</p>
      <form onSubmit={f.submit(async (v) => { const u = await login(v); nav(landing(u, loc.state?.from), { replace: true }); })} noValidate>
        {f.error && <div className="form-error" role="alert">{f.error}</div>}
        <Field label="Email" type="email" autoComplete="email" {...f.bind('email')} />
        <Field label="Password" type="password" autoComplete="current-password" {...f.bind('password')} />
        <button className="btn btn-primary btn-block" disabled={f.busy}>{f.busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="small" style={{ marginTop: 16 }}><Link to="/forgot-password">Forgot your password?</Link></p>
      <p className="small muted">New to QejaniLink? <Link to="/register" state={loc.state}>Create an account</Link></p>
    </div></div>
  );
}

export function Register() {
  const { register } = useAuth(); const nav = useNavigate(); const loc = useLocation(); const [unis, setUnis] = useState([]);
  useEffect(() => { catalogApi.universities().then((d) => setUnis(d.universities)).catch(() => {}); }, []);
  const f = useForm({ fullName: '', email: '', phone: '', password: '', universityId: '' }, (v) => ({
    fullName: validators.required(v.fullName, 'Your name') || (v.fullName.trim().length < 2 ? 'Enter your full name' : ''), email: validators.email(v.email),
    phone: v.phone ? validators.phone(v.phone) : '', password: validators.password(v.password) }));
  return (
    <div className="container"><div className="auth-wrap card pad tactile">
      <h1 style={{ fontSize: '2rem' }}>Join your campus marketplace</h1><p className="muted">Free for everyone. No card needed.</p>
      <form onSubmit={f.submit(async (v) => { await register({ fullName: v.fullName.trim(), email: v.email.trim(), password: v.password, phone: v.phone || '', universityId: v.universityId || null }); nav(loc.state?.from || '/', { replace: true }); })} noValidate>
        {f.error && <div className="form-error" role="alert">{f.error}</div>}
        <Field label="Full name" autoComplete="name" {...f.bind('fullName')} />
        <Field label="Email" type="email" autoComplete="email" {...f.bind('email')} />
        <Field label="Phone (optional)" type="tel" autoComplete="tel" hint="Used only for your appointments and orders." {...f.bind('phone')} />
        <Field as="select" label="University (optional)" {...f.bind('universityId')}><option value="">Select…</option>{unis.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Field>
        <Field label="Password" type="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." {...f.bind('password')} />
        <button className="btn btn-primary btn-block" disabled={f.busy}>{f.busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="small muted" style={{ marginTop: 16 }}>Already have an account? <Link to="/login" state={loc.state}>Sign in</Link></p>
    </div></div>
  );
}

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const f = useForm({ email: '' }, (v) => ({ email: validators.email(v.email) }));
  return (
    <div className="container"><div className="auth-wrap card pad tactile">
      <h1 style={{ fontSize: '2rem' }}>Reset your password</h1>
      {sent ? <div className="form-success" role="status">If that email has an account, a reset link is on its way. It expires in 1 hour.</div> : (
        <form onSubmit={f.submit(async (v) => { await authApi.forgot({ email: v.email.trim() }); setSent(true); })} noValidate>
          {f.error && <div className="form-error" role="alert">{f.error}</div>}
          <Field label="Email" type="email" {...f.bind('email')} /><button className="btn btn-primary btn-block" disabled={f.busy}>{f.busy ? 'Sending…' : 'Send reset link'}</button>
        </form>)}
      <p className="small" style={{ marginTop: 16 }}><Link to="/login">Back to sign in</Link></p>
    </div></div>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams(); const token = params.get('token') || ''; const [done, setDone] = useState(false);
  const f = useForm({ password: '' }, (v) => ({ password: validators.password(v.password) }));
  return (
    <div className="container"><div className="auth-wrap card pad tactile">
      <h1 style={{ fontSize: '2rem' }}>Choose a new password</h1>
      {!token ? <div className="form-error">This link is missing its token. Request a new reset email.</div> : done ? <div className="form-success">Password updated. <Link to="/login">Sign in</Link></div> : (
        <form onSubmit={f.submit(async (v) => { await authApi.reset({ token, password: v.password }); setDone(true); })} noValidate>
          {f.error && <div className="form-error" role="alert">{f.error}</div>}
          <Field label="New password" type="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." {...f.bind('password')} />
          <button className="btn btn-primary btn-block" disabled={f.busy}>{f.busy ? 'Saving…' : 'Update password'}</button>
        </form>)}
    </div></div>
  );
}
