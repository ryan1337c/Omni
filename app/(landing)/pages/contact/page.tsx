'use client';

import React, {useEffect, useState} from 'react';
import Link from 'next/link';
import { FaEnvelope, FaGithub, FaLinkedin, FaPaperPlane, FaUser } from 'react-icons/fa';
import { Loader2 } from 'lucide-react';
import {
  MAX_CONTACT_MESSAGE_LENGTH,
  MAX_CONTACT_NAME_LENGTH,
  MAX_EMAIL_LENGTH,
} from '@/lib/inputLimits';
import { heroFraunces } from '@/app/components/landing/heroFonts';

export default function ContactPage() {
  const [mounted, setMounted] = useState(false);
  const [status, setStatus] = useState<{ type: 'idle' | 'sending' | 'error', message: string}>({
    type: 'idle',
    message: 'Send Message',
  })
  const [messageLength, setMessageLength] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus({ type: 'sending', message: 'Sending...'});
    const formData = new FormData(event.currentTarget);
    const data = Object.fromEntries(formData.entries());
    const { name, email, message} = data;

    try {
        const response = await fetch("/api/contact", {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, message })
        });
        const responseData = await response.json();
        const msg = responseData.error || responseData.message || 'An unexpected error occurred';
        if (response.ok) {
            setStatus({ type: 'idle', message: 'Send Message'});
            (event.target as HTMLFormElement).reset();
            setMessageLength(0);
        } else {
            setStatus({ type: 'error', message: msg });
        }
    } catch (error: any) {
        const message = error.message || 'An unexpected error occurred';
        console.error(message);
        setStatus({ type: 'error', message: message});
    }
  };

  return (
    <>
        {mounted && (
                <div className="flex flex-col min-h-screen text-black bg-landingPageLight dark:text-white dark:bg-landingPage animate-fade-in">
                    <div className="flex-grow flex flex-col items-center p-6 pt-28 pb-16">
                        <div className="w-full max-w-6xl mx-auto">

                            {/* --- Page Header (Theme-Aware) --- */}
                            <div className="text-center mb-20 md:mb-24">
                                <h1 className={`${heroFraunces.className} text-5xl font-medium leading-[0.95] tracking-[-0.025em] text-[#0f172a] dark:text-white [font-variation-settings:'opsz'_144,'SOFT'_50,'WONK'_0]`}>
                                    Get In <span className="italic [font-variation-settings:'opsz'_144,'SOFT'_30,'WONK'_1]">Touch</span>
                                </h1>
                            </div>

                            {/* --- Main Content Box (Theme-Aware) --- */}
                            <div className="backdrop-blur-sm border rounded-2xl shadow-[0_4px_14px_rgba(242,143,114,0.16)] p-8 md:p-14 bg-white/60 border-[#F9B8A0] dark:bg-slate-900/50 dark:border-indigo-500/20 dark:shadow-lg">
                                <div className="grid md:grid-cols-2 gap-12 md:gap-16 items-start">

                                    {/* --- Left Column (Theme-Aware) --- */}
                                    <div className="flex flex-col gap-10">
                                        <div>
                                            <h2 className={`${heroFraunces.className} text-2xl font-medium mb-4 text-slate-800 dark:text-white tracking-[-0.02em] [font-variation-settings:'opsz'_72,'SOFT'_50,'WONK'_0]`}>Contact Information</h2>
                                            <p className="mb-6 text-slate-500 dark:text-gray-400">
                                                Feel free to contact me by email or connect on my professional networks for questions, issues, or suggestions for improvement.
                                            </p>
                                            
                                            <a href="mailto:ryanchen1337@gmail.com"
                                            className="flex items-center gap-4 text-lg transition-colors duration-300 group text-slate-700 hover:text-[#EE6B44] dark:text-gray-300 dark:hover:text-indigo-400"
                                            >
                                            <FaEnvelope className="size-6 transition-colors duration-300 text-[#0f172a] group-hover:text-[#0f172a] dark:text-white dark:group-hover:text-indigo-400" />
                                            <span>ryanchen1337@gmail.com</span>
                                            </a>
                                        </div>

                                        <div>
                                            <h2 className={`${heroFraunces.className} text-2xl font-medium mb-4 text-slate-800 dark:text-white tracking-[-0.02em] [font-variation-settings:'opsz'_72,'SOFT'_50,'WONK'_0]`}>Follow Me</h2>
                                            <div className="flex items-center gap-6">
                                                <Link href="https://github.com/ryan1337c" target="_blank" rel="noopener noreferrer">
                                                    <FaGithub className="size-8 transition-colors duration-300 text-slate-500 hover:text-black dark:text-gray-400 dark:hover:text-white" />
                                                </Link>
                                                <Link href="https://www.linkedin.com/in/ryan-chen-296094239/" target="_blank" rel="noopener noreferrer">
                                                    <FaLinkedin className="size-8 transition-colors duration-300 text-slate-500 hover:text-black dark:text-gray-400 dark:hover:text-white" />
                                                </Link>
                                            </div>
                                        </div>
                                    </div>

                                    {/* --- Right Column: Contact Form (Theme-Aware) --- */}
                                    <div>
                                    <h2 className={`${heroFraunces.className} text-2xl font-medium mb-4 text-slate-800 dark:text-white tracking-[-0.02em] [font-variation-settings:'opsz'_72,'SOFT'_50,'WONK'_0]`}>Send a Message</h2>
                                    <form onSubmit={handleSubmit} className="space-y-8">
                                        {/* Name Input */}
                                        <div className="relative">
                                        <input
                                            type="text" id="name" name="name" required maxLength={MAX_CONTACT_NAME_LENGTH}
                                            className="w-full border rounded-lg pl-4 pr-12 py-3 focus:outline-none focus:ring-1 transition-shadow duration-300 bg-slate-100/60 border-slate-300 text-black placeholder-slate-400 focus:ring-[#F28F72] dark:bg-slate-800/60 dark:border-slate-700 dark:text-white dark:placeholder-gray-500 dark:focus:ring-indigo-500"
                                            placeholder="Your Name"
                                        />
                                        <FaUser className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#EE6B44] dark:text-gray-500" />
                                        </div>

                                        {/* Email Input */}
                                        <div className="relative">
                                        <input
                                            type="email" id="email" name="email" required maxLength={MAX_EMAIL_LENGTH}
                                            className="w-full border rounded-lg pl-4 pr-12 py-3 focus:outline-none focus:ring-1 transition-shadow duration-300 bg-slate-100/60 border-slate-300 text-black placeholder-slate-400 focus:ring-[#F28F72] dark:bg-slate-800/60 dark:border-slate-700 dark:text-white dark:placeholder-gray-500 dark:focus:ring-indigo-500"
                                            placeholder="Your Email"
                                        />
                                        <FaEnvelope className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#EE6B44] dark:text-gray-500" />
                                        </div>

                                        {/* Message Textarea */}
                                        <div>
                                            <textarea
                                                id="message" name="message" rows={8} required
                                                maxLength={MAX_CONTACT_MESSAGE_LENGTH}
                                                onChange={(e) => setMessageLength(e.target.value.length)}
                                                className="w-full border rounded-lg px-4 py-3 focus:outline-none focus:ring-1 transition-shadow duration-300 bg-slate-100/60 border-slate-300 text-black placeholder-slate-400 focus:ring-[#F28F72] dark:bg-slate-800/60 dark:border-slate-700 dark:text-white dark:placeholder-gray-500 dark:focus:ring-indigo-500"
                                                placeholder="Your Message"
                                            ></textarea>
                                            <p className="mt-1 text-right text-xs text-slate-400">
                                                {messageLength.toLocaleString("en-US")}/{MAX_CONTACT_MESSAGE_LENGTH.toLocaleString("en-US")}
                                            </p>
                                        </div>

                                        {/* Submit Button */}
                                        <button
                                        type="submit" disabled={status.type === 'sending'}
                                        className="w-full flex items-center justify-center gap-3 py-3 px-6 text-white font-semibold rounded-lg transition-all duration-300 disabled:cursor-not-allowed bg-[#EE6B44] hover:bg-[#E55A31] disabled:bg-[#F5A68E] disabled:text-white dark:bg-btnDark dark:hover:bg-btnDarkHover dark:disabled:bg-indigo-800 dark:text-white dark:disabled:text-white"
                                        >
                                        {status.type === 'sending' ? (
                                            <><Loader2 className="animate-spin" size={20} /><span>{status.message}</span></>
                                        ) : (
                                            <><span className={status.type === 'error' ? 'text-red-300' : ''}>{status.message}</span><FaPaperPlane /></>
                                        )}
                                        </button>
                                    </form>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
        )}
    </>
  );
}
