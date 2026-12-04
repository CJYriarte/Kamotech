import React from 'react';
import { Link } from 'react-router-dom';
import { COMPANY_NAME } from '../../utils/privacy';



/* A small footer for the customer pages, with the link to the Privacy Policy */
export default function SiteFooter() {
  return (
    <footer className="border-t border-cyan-pale bg-white">
      <div className="container mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ink-muted">
        <span>&copy; {new Date().getFullYear()} {COMPANY_NAME}</span>

        <Link to="/privacy" className="text-sky-primary font-medium hover:underline">
          Privacy Policy
        </Link>
      </div>
    </footer>
  );
}
