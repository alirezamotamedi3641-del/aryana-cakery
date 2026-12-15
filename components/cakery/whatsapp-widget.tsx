'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';

const WHATSAPP_BASE_URL = 'https://wa.me/447587244923';
const WHATSAPP_DISPLAY_NUMBER = '+44 7587 244923';

interface ChatOption {
  id: string;
  emoji: string;
  label: string;
  message: string;
}

const CHAT_OPTIONS: ChatOption[] = [
  {
    id: 'order-cake',
    emoji: '🎂',
    label: 'Order a Cake',
    message:
      "Hi Aryana! I'd love to order a cake. Could you help me with the options and availability?",
  },
  {
    id: 'cake-quote',
    emoji: '💰',
    label: 'Get a Cake Quote',
    message:
      'Hi! I have a cake design in mind and would love to get a quote. Can I share some details and photos with you?',
  },
  {
    id: 'ask-order',
    emoji: '📦',
    label: 'Ask About My Order',
    message:
      "Hi! I've already placed an order with Aryana Cakery and have a question about it.",
  },
  {
    id: 'collection-delivery',
    emoji: '🚚',
    label: 'Collection & Delivery',
    message:
      "Hi! I'd like to ask about cake collection or delivery arrangements.",
  },
  {
    id: 'something-else',
    emoji: '💬',
    label: 'Something Else',
    message:
      'Hi Aryana! I have a question about your cakes. Could you please help me?',
  },
];

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M16.01 3.2C8.94 3.2 3.2 8.94 3.2 16c0 2.26.59 4.46 1.71 6.4L3.1 28.9l6.67-1.75A12.75 12.75 0 0 0 16.01 28.8c7.06 0 12.8-5.74 12.8-12.8S23.07 3.2 16.01 3.2Zm0 23.43c-1.95 0-3.86-.52-5.53-1.51l-.4-.24-3.96 1.04 1.06-3.86-.26-.41a10.6 10.6 0 0 1-1.63-5.65c0-5.87 4.78-10.64 10.65-10.64 2.84 0 5.51 1.11 7.52 3.12a10.56 10.56 0 0 1 3.12 7.52c0 5.87-4.78 10.63-10.57 10.63Zm5.84-7.97c-.32-.16-1.9-.94-2.19-1.05-.29-.11-.51-.16-.72.16-.21.32-.83 1.05-1.01 1.26-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.89-1.78-2.21-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.74-.99-2.38-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.1-1.12 2.67s1.15 3.1 1.31 3.31c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.68.77.24 1.47.21 2.02.13.62-.09 1.9-.78 2.17-1.53.27-.75.27-1.39.19-1.53-.08-.13-.29-.21-.61-.37Z" />
    </svg>
  );
}

function buildWhatsAppUrl(message?: string): string {
  if (!message) {
    return WHATSAPP_BASE_URL;
  }
  return `${WHATSAPP_BASE_URL}?text=${encodeURIComponent(message)}`;
}

export function WhatsAppWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[45] flex flex-col items-end pointer-events-none pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Chat Box Panel */}
      <div
        id={panelId}
        role="dialog"
        aria-labelledby={titleId}
        aria-hidden={!isOpen}
        className={`mb-3 w-[min(348px,calc(100vw-2rem))] origin-bottom-right rounded-[22px] border border-[#dfece5] bg-white shadow-[0_20px_50px_rgba(12,42,30,0.16),0_4px_16px_rgba(11,122,92,0.08)] overflow-hidden transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          isOpen
            ? 'pointer-events-auto opacity-100 scale-100 translate-y-0'
            : 'pointer-events-none opacity-0 scale-95 translate-y-2.5'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-[#0B7A5C] px-4 py-3.5 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
              <WhatsAppIcon className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <div
                id={titleId}
                className="display truncate text-[1.06rem] font-medium leading-tight tracking-[-0.02em] text-white!"
              >
                Aryana Cakery
              </div>
              <div className="mt-0.5 truncate text-[0.76rem] leading-tight text-white/95!">
                WhatsApp · Leeds
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              triggerRef.current?.focus();
            }}
            tabIndex={isOpen ? 0 : -1}
            aria-label="Close WhatsApp chat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/15 text-white! transition-colors duration-150 hover:bg-black/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[min(64dvh,430px)] overflow-y-auto bg-white px-4 py-3.5">
          {/* Greeting Bubble */}
          <div className="mb-3.5 rounded-2xl rounded-tl-sm bg-[#E9F8EE] px-3.5 py-3">
            <div className="text-[0.9rem] leading-snug font-medium text-[#1e2f28]!">
              Hi lovely! 💕 How can we help you today?
            </div>
          </div>

          {/* Clickable Options */}
          <nav aria-label="WhatsApp quick message options">
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {CHAT_OPTIONS.map((option) => (
                <li key={option.id}>
                  <a
                    href={buildWhatsAppUrl(option.message)}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={isOpen ? 0 : -1}
                    onClick={() => setIsOpen(false)}
                    className="group flex min-h-[46px] items-center justify-between gap-2.5 rounded-[14px] border border-[#dcece3] bg-white px-3.5 py-2.5 text-[0.87rem] font-medium text-[#1e2f28]! transition-[background-color,border-color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-px hover:border-[#25D366] hover:bg-[#effbf3] hover:text-[#075E54]! hover:shadow-[0_4px_12px_rgba(37,211,102,0.14)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B7A5C]"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="shrink-0 text-[1rem] leading-none"
                        aria-hidden="true"
                      >
                        {option.emoji}
                      </span>
                      <span className="truncate leading-snug">
                        {option.label}
                      </span>
                    </span>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[#5da887] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0B7A5C]"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#e8f1ec] bg-[#fafdfb] px-4 py-2.5 text-[0.74rem] text-[#566b62]">
          <span>Opens directly in WhatsApp</span>
          <a
            href={WHATSAPP_BASE_URL}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={isOpen ? 0 : -1}
            onClick={() => setIsOpen(false)}
            className="font-semibold text-[#0B7A5C]! transition-colors hover:text-[#075E54]! hover:underline underline-offset-2 whitespace-nowrap"
          >
            {WHATSAPP_DISPLAY_NUMBER}
          </a>
        </div>
      </div>

      {/* Floating WhatsApp Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={isOpen ? 'Close WhatsApp chat' : 'Chat with Aryana Cakery on WhatsApp'}
        className="pointer-events-auto group relative flex h-[54px] w-[54px] sm:h-[58px] sm:w-[58px] items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_10px_28px_rgba(37,211,102,0.38),0_2px_8px_rgba(7,94,84,0.16)] ring-2 ring-white/95 transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#1ebe5d] hover:shadow-[0_14px_32px_rgba(37,211,102,0.46),0_4px_10px_rgba(7,94,84,0.18)] active:scale-95 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#0B7A5C]"
      >
        <span
          className={`absolute flex items-center justify-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            isOpen
              ? 'opacity-0 scale-75 rotate-45'
              : 'opacity-100 scale-100 rotate-0'
          }`}
          aria-hidden="true"
        >
          <WhatsAppIcon className="h-[26px] w-[26px] sm:h-[28px] sm:w-[28px]" />
        </span>
        <span
          className={`absolute flex items-center justify-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            isOpen
              ? 'opacity-100 scale-100 rotate-0'
              : 'opacity-0 scale-75 -rotate-45'
          }`}
          aria-hidden="true"
        >
          <X className="h-6 w-6" />
        </span>
      </button>
    </div>
  );
}
