// =====================================================================
// services/apiClient.js
// Taga-tawag sa Express backend. Isinasama nito ang login token ng user.
//
// BAGO sa bersyong ito:
//  - Kapag may error, ang Error object ay may "code" at "status" na rin
//    (halimbawa code = 'PASSWORD_CHANGE_REQUIRED', status = 403).
//  - Hindi na babagsak ang code kapag hindi JSON ang sagot ng server.
// =====================================================================

import { supabase } from './supabaseClient';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';



export async function apiRequest(path, options = {}) {
  // Kunin ang token ng kasalukuyang naka-login na user
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;

  let response;

  try {
    response = await fetch(`${API_BASE_URL}/api/v1${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (networkError) {
    // Hindi naabot ang server (patay ang server, mali ang URL, CORS, atbp.)
    throw new Error('Cannot reach the server. Please check that it is running.');
  }

  // Subukang basahin ang JSON. Kung hindi JSON, gawing walang laman na object.
  let body = {};

  try {
    body = await response.json();
  } catch (parseError) {
    body = {};
  }

  if (!response.ok) {
    const error = new Error(body.error || 'Request failed');
    error.code = body.code || '';
    error.status = response.status;
    throw error;
  }

  return body;
}
