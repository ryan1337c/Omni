'use client'
import React, { useState, useEffect } from 'react'
import Link from 'next/link';
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { ChevronLeft } from "lucide-react";
import { AuthServices } from '@/lib/authServices';
import { MAX_EMAIL_LENGTH, MAX_PASSWORD_LENGTH } from '@/lib/inputLimits';
import googleButtonLight from './assets/google_signin_buttons/web/1x/btn_google_signin_light_normal_web.png';
import googleButtonDark from './assets/google_signin_buttons/web/1x/btn_google_signin_dark_normal_web.png';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleGoogleSignIn = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    const auth = new AuthServices();
    try {
      await auth.oAuthSignup();
    }
    catch (error: any) {
      console.log('Error in signing in with google oAuth.');
      setIsProcessing(false);
    }
  }

  // Cleanup effect
  useEffect(() => {
    return () => {
      // Ensures that if the user leaves this page, the cursor is normal
      document.body.style.cursor = 'default';
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(''); 
    setIsProcessing(true);

    // FORCE the cursor on the entire body
    document.body.style.cursor = 'wait';

    const auth = new AuthServices();
    try {
      await auth.login(email, password);

      // 3. Reset cursor before navigating
      document.body.style.cursor = 'default';

      // Full navigation so the proxy sees the fresh session cookie; a client-side
      // replace can reuse a cached pre-login redirect back to /pages/login.
      window.location.replace('/pages/home');
    }
    catch (error: any) {
      const message = error.message || 'An unexpected error occurred';
      console.error(`${message}`);
      setLoginError(message);
      setIsProcessing(false);
      // RESET the cursor if login fails
      document.body.style.cursor = 'default';
    }
  }

  return (
    <div>
      <div className="min-h-screen flex bg-landingPageLight text-black dark:bg-landingPage dark:text-white">
        {/* Back Button */}
        <div className="absolute top-4 left-4">
          <Link 
            href={`/`} 
            tabIndex={isProcessing ? -1 : 0}
            className={`group flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-coral-600 dark:text-gray-300 dark:hover:text-white ${isProcessing ? 'pointer-events-none opacity-50' : ''}`}
          >
            <ChevronLeft size={18} aria-hidden="true" className="transition-transform duration-200 group-hover:-translate-x-0.5" />
            Back
          </Link>
        </div>

        {/* --- FORM CONTAINER --- */}
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-sm">
            <div className="mb-6 text-center">
              <strong className="text-3xl font-bold">Sign in to your account</strong>
              <p className={`text-red-500 text-sm mt-2 ${loginError ? 'visible' : 'invisible'}`}>{loginError || '\u00A0'}</p>
            </div>

            <form className="space-y-6" onSubmit={handleSubmit}>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-gray-200">
                  Email
                </label>
                <div className="mt-2">
                  <input 
                    id="email" 
                    disabled={isProcessing}
                    name="email" 
                    type="email" 
                    autoComplete='off' 
                    required 
                    maxLength={MAX_EMAIL_LENGTH}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`block w-full rounded-md border-0 py-2 px-3 shadow-sm ring-1 ring-inset sm:text-sm focus:ring-1 focus:ring-inset bg-white text-black ring-slate-300 focus:ring-coral-300 dark:bg-slate-800 dark:text-white dark:ring-slate-600 dark:focus:ring-btnDark appearance-none 
                      ${isProcessing ? 'opacity-50 pointer-events-none' : '' }`}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor='password' className="block text-sm font-medium text-slate-700 dark:text-gray-200">Password</label>
                  <div className="text-sm">
                    <Link 
                      href='./recovery/forgotPassword' 
                      tabIndex={isProcessing ? -1 : 0}
                      className={`font-semibold text-coral-600 hover:text-coral-500 dark:text-indigo-300 dark:hover:text-indigo-200 ${isProcessing ? 'pointer-events-none opacity-50' : ''}`}
                    >
                      Forgot password?
                    </Link>
                  </div>
                </div>
                <div className="mt-2 relative">
                  <input
                    id='password'
                    disabled={isProcessing}
                    type={showPassword ? 'text' : 'password'}
                    name='password'
                    onChange={e => setPassword(e.target.value)}
                    required
                    maxLength={MAX_PASSWORD_LENGTH}
                    autoComplete='off'
                    className={`block w-full rounded-md border-0 py-2 px-3 shadow-sm ring-1 ring-inset sm:text-sm pr-10 focus:ring-1 focus:ring-inset bg-white text-black ring-slate-300 focus:ring-coral-300 dark:bg-slate-800 dark:text-white dark:ring-slate-600 dark:focus:ring-btnDark appearance-none
                      ${isProcessing ? 'opacity-70 pointer-events-none' : ''}`}
                  />
                  <button
                    type="button"
                    disabled={isProcessing}
                    className={`absolute inset-y-0 right-0 pr-3 flex items-center text-gray-500 cursor-pointer focus:outline-none ${isProcessing ? 'opacity-70 cursor-wait' : ''}`}
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <FaEyeSlash className="h-5 w-5" /> : <FaEye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center space-y-4 pt-2">
                <button 
                type='submit' 
                disabled={isProcessing}
                className={`w-full justify-center rounded-md py-2 px-4 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-600 bg-coral-600 hover:bg-coral-700 dark:bg-indigo-500 dark:hover:bg-indigo-400
                ${isProcessing ? 'opacity-70 pointer-events-none' : ''}`}>
                  Sign In
                </button>
                <p className="text-sm text-slate-600 dark:text-gray-300">
                  Don&apos;t have an account?
                  <Link 
                    href='./register' 
                    tabIndex={isProcessing ? -1 : 0}
                    className={`font-semibold ml-1 text-coral-600 hover:text-coral-500 dark:text-indigo-300 dark:hover:text-indigo-200 ${isProcessing ? 'pointer-events-none opacity-50' : ''}`}
                  >
                    Sign Up
                  </Link>
                </p>
                <div className="w-full flex items-center gap-4 text-sm pt-3">
                  <hr className="w-full border-t border-slate-300 dark:border-white" />
                  <span className="text-slate-500 dark:text-gray-300">OR</span>
                  <hr className="w-full border-t border-slate-300 dark:border-white" />
                </div>
                <button type="button" disabled={isProcessing} onClick={handleGoogleSignIn} className={isProcessing ? 'opacity-50 grayscale pointer-events-none' : ''}>
                    {/* Replaced logic with Tailwind's dark: visibility classes */}
                    <img src={googleButtonLight.src} alt="google sign in" className="dark:hidden" />
                    <img src={googleButtonDark.src} alt="google sign in" className="hidden dark:block" />
                </button>
              </div>
            </form>
          </div>
        </div>
        <div className="flex-1 bg-white border hidden border-zinc-50 md:flex md:justify-center md:items-center h-screen">
          <div className="text-center">
            {/* SVG Content remains unchanged as it was hardcoded to a specific color */}
            <svg className="ghost text-coral-400 dark:text-[#4F46E5]" version="1.1" id="Layer_1" xmlns="http://www.w3.org/2000/svg" x="0px" y="0px"
              width="150.433px" height="103.594px" viewBox="0 0 200 137.728" >
              <path fill="currentColor" d="M100,31.34 C118.26,31.34 143.6,0.05 170.97,0 C185.94,-0.03 192.62,11.38 192.8,24.97 C192.99,38.6 187.61,47.55 187.48,55.2 C187.31,65.65 200.18,90.57 200,111.07 C199.84,128.69 189.08,139.72 176.49,137.53 C163.84,135.35 149.46,122.85 141.64,120.11 C133.48,117.24 123.87,125.75 100.2,125.75 C76.13,125.75 66.52,117.24 58.46,120.07 C50.54,122.85 36.16,135.35 24.15,137.43 C10.92,139.72 0.16,128.69 0,111.17 C-0.18,90.57 12.69,65.65 12.52,55.28 C12.39,47.55 7.01,38.6 7.2,25.27 C7.38,11.38 14.06,-0.03 28.9,0 C56.4,0.05 81.74,31.34 100,31.34 Z"/>
              <circle cx="69.44" cy="65.44" r="8.83" fill="#FFFFFF"/>
              <circle cx="130.56" cy="65.44" r="8.83" fill="#FFFFFF"/>
              <path d="M71.916,62.782c0.05-1.108-0.809-2.046-1.917-2.095c-0.673-0.03-1.28,0.279-1.667,0.771 c-0.758,0.766-2.483,2.235-4.696,2.358c-1.696,0.094-3.438-0.625-5.191-2.137c-0.003-0.003-0.007-0.006-0.011-0.009l0.002,0.005 c-0.332-0.294-0.757-0.488-1.235-0.509c-1.108-0.049-2.046,0.809-2.095,1.917c-0.032,0.724,0.327,1.37,0.887,1.749 c-0.001,0-0.002-0.001-0.003-0.001c2.221,1.871,4.536,2.88,6.912,2.986c0.333,0.014,0.67,0.012,1.007-0.01 c3.163-0.191,5.572-1.942,6.888-3.166l0.452-0.453c0.021-0.019,0.04-0.041,0.06-0.061l0.034-0.034 c-0.007,0.007-0.015,0.014-0.021,0.02C71.666,63.771,71.892,63.307,71.916,62.782z" fill="#FFFFFF" transform="translate(16.37 -11.21) scale(1.3242)"/>
            </svg>

            <p className="shadowFrame">
              <svg version="1.1" className="shadow" id="Layer_1" xmlns="http://www.w3.org/2000/svg" x="61px" y="20px"
                width="122.436px" height="39.744px" viewBox="0 0 122.436 39.744" >
                <ellipse fill="#1e293b" cx="61.128" cy="19.872" rx="49.25" ry="8.916" />
              </svg>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login