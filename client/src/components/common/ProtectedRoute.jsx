// =====================================================================
// components/common/ProtectedRoute.jsx
// Bantay ng mga pahinang kailangan ng login.
//
// Mga tseke (ayon sa pagkakasunod):
//  1. Walang login          -> ibalik sa /login
//  2. Kailangan pang palitan ang temporary password
//     (must_change_password) -> ipadala sa /change-password   <-- BAGO
//  3. Hindi pinapayagan ang role -> ibalik sa home
//  4. Okay lahat            -> ipakita ang pahina
// =====================================================================

import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';



export default function ProtectedRoute({ allowedRoles }) {
  const { user, profile } = useAuth();

  // 1) Hindi naka-login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // 2) Naka-login pero kailangan pang magpalit ng temporary password.
  //    (Kapag wala pang profile, lalaktawan ito; ang server ay hinaharang
  //    din ang lahat ng ibang request hangga't hindi napapalitan.)
  if (profile && profile.must_change_password === true) {
    return <Navigate to="/change-password" replace />;
  }

  // 3) Naka-login pero hindi pinapayagan ang role sa pahinang ito
  if (allowedRoles && (!profile || !allowedRoles.includes(profile.role))) {
    return <Navigate to="/" replace />;
  }

  // 4) Pasado
  return <Outlet />;
}
