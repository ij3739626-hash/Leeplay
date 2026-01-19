
import React from 'react';
import { User } from '../types';

interface NavbarProps {
  user: User | null;
  onLogout: () => void;
  onNavigate: (path: string) => void;
}

const Navbar: React.FC<NavbarProps> = ({ user, onLogout, onNavigate }) => {
  return (
    <nav className="sticky top-0 z-50 glass px-6 py-4 flex justify-between items-center mb-8">
      <div 
        className="flex items-center gap-2 cursor-pointer" 
        onClick={() => onNavigate('home')}
      >
        <div className="bg-indigo-600 p-2 rounded-lg">
          <i className="fas fa-play text-white text-xl"></i>
        </div>
        <span className="text-2xl font-black tracking-tighter bg-gradient-to-r from-white to-zinc-500 bg-clip-text text-transparent">
          LEEPLAY
        </span>
      </div>

      <div className="flex items-center gap-6">
        {user ? (
          <>
            {user.is_admin && (
              <button 
                onClick={() => onNavigate('admin')}
                className="text-zinc-400 hover:text-white font-medium transition-colors"
              >
                Admin Console
              </button>
            )}
            <div className="flex items-center gap-3 bg-zinc-800/50 px-4 py-2 rounded-full border border-zinc-700">
              <span className="text-sm font-medium text-zinc-300">{user.email}</span>
              <button 
                onClick={onLogout}
                className="text-zinc-500 hover:text-red-400 transition-colors"
              >
                <i className="fas fa-sign-out-alt"></i>
              </button>
            </div>
          </>
        ) : (
          <button 
            onClick={() => onNavigate('login')}
            className="bg-white text-black px-6 py-2 rounded-full font-bold hover:bg-zinc-200 transition-all"
          >
            Sign In
          </button>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
