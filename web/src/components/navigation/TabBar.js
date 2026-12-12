import React from 'react';
import { NavLink } from 'react-router-dom';
import { IconActivity, IconHeart, IconHome, IconSearch, IconUser } from '../common/Icons';
import { useAuth } from '../../contexts/AuthContext';

/** Mobile bottom navigation. Explore sits in the middle as the raised primary action; Help lives in the account menu and footer. */
export default function TabBar() {
  const { user } = useAuth();
  const items = [['/', 'Home', IconHome, true], ['/saved', 'Saved', IconHeart], ['/explore', 'Explore', IconSearch, false, true], ['/activity', 'Activity', IconActivity], [user ? '/profile' : '/login', user ? 'Profile' : 'Sign in', IconUser]];
  return (
    <nav className="tabbar" aria-label="Primary">
      {items.map(([to, label, Icon, end, center]) => (
        <NavLink key={label} to={to} end={end} className={({ isActive }) => `${center ? 'tab-center' : ''} ${isActive ? 'active' : ''}`}><span className="tab-ico"><Icon /></span><span className="tab-label">{label}</span></NavLink>
      ))}
    </nav>
  );
}
