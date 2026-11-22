'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageCircle,
  Sparkles,
  Store,
  Truck,
  Upload,
} from 'lucide-react';
import { cakes, type CakeImage } from '@/lib/cakery';

interface UploadedImage {
  name: string;
  url: string;
}

type DesignApproach = '' | 'examples' | 'own-design' | 'help-me';
type TierChoice = '' | '1' | '2' | '3' | '4' | '5+';

interface FormState {
  occasion: string;
  date: string;
  preferredTime: string;
  // Celebration / personalisation context
  birthdayFor: string;
  childFor: string;
  birthdayName: string;
  birthdayAge: string;
  milestone: string;
  occasionSub: string;
  occasionName: string;
  weddingVenue: string;
  company: string;
  logoCake: string;
  // Theme & personalisation
  theme: string;
  customTheme: string;
  designApproach: DesignApproach;
  selectedExamples: string[];
  images: UploadedImage[];
  budget: string;
  shape: string;
  colours: string;
  inscription: string;
  additionalNotes: string;
  // Cake size & tiers
  tierCount: TierChoice;
  tierSizes: number[]; // Ordered top tier -> bottom tier in inches
  // Flavours & dietary
  sponge: string;
  buttercream: string;
  sauce: string;
  dietary: string[];
  allergies: string;
  // Collection / delivery
  handover: string;
  address: string;
  postcode: string;
  city: string;
  deliveryNotes: string;
  // Contact
  name: string;
  phone: string;
  email: string;
  contactMethod: string;
  // Confirmation
  agreement: boolean;
}

const INITIAL_STATE: FormState = {
  occasion: '',
  date: '',
  preferredTime: '',
  birthdayFor: '',
  childFor: '',
  birthdayName: '',
  birthdayAge: '',
  milestone: '',
  occasionSub: '',
  occasionName: '',
  weddingVenue: '',
  company: '',
  logoCake: '',
  theme: '',
  customTheme: '',
  designApproach: '',
  selectedExamples: [],
  images: [],
  budget: '',
  shape: '',
  colours: '',
  inscription: '',
  additionalNotes: '',
  tierCount: '',
  tierSizes: [],
  sponge: '',
  buttercream: '',
  sauce: '',
  dietary: [],
  allergies: '',
  handover: '',
  address: '',
  postcode: '',
  city: 'Leeds',
  deliveryNotes: '',
  name: '',
  phone: '',
  email: '',
  contactMethod: '',
  agreement: false,
};

const COLLECTION_ADDRESS = '314 Stanningley Road, Bramley, Leeds, LS13 3EG';
const WHATSAPP_NUMBER_DISPLAY = '07490 284381';
const WHATSAPP_URL =
  'https://wa.me/447490284381?text=Hello%20Aryana%20Cakery%2C%20I%20would%20love%20to%20enquire%20about%20a%20bespoke%20cake%20with%20more%20than%204%20tiers.';
const WHATSAPP_WEDDING_URL =
  'https://wa.me/447490284381?text=Hello%20Aryana%20Cakery%2C%20I%20am%20enquiring%20about%20a%20wedding%20cake%20at%20short%20notice.';

const COLLECTION_TIME_SLOTS = [
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '12:30 PM',
  '1:00 PM',
  '1:30 PM',
  '2:00 PM',
  '2:30 PM',
  '3:00 PM',
];

const occasionChoices: [string, string, string][] = [
  ['Birthday', '🎂', 'Birthday'],
  ['Wedding', '💍', 'Wedding'],
  ['Baby shower', '🍼', 'Baby shower'],
  ['Anniversary', '💕', 'Anniversary'],
  ['Engagement', '💎', 'Engagement'],
  ['Graduation', '🎓', 'Graduation'],
  ['Corporate', '🎁', 'Corporate'],
  ['Other', '✨', 'Something else'],
];

const kidThemeBoy: [string, string][] = [
  ['Superheroes', '🦸'],
  ['Football', '⚽'],
  ['Dinosaurs', '🦕'],
  ['Cars & racing', '🏎️'],
  ['Gaming', '🎮'],
  ['Animals', '🦁'],
  ['Animated characters', '🎬'],
  ['Space', '🚀'],
  ['Princess / fairytale', '👑'],
  ['Surprise me', '🎉'],
];

const kidThemeGirl: [string, string][] = [
  ['Princess / fairytale', '👑'],
  ['Disney / animation', '✨'],
  ['Unicorns & rainbows', '🦄'],
  ['Butterflies & flowers', '🦋'],
  ['Mermaids', '🧜'],
  ['Animals', '🐻'],
  ['Superheroes', '🦸'],
  ['Football', '⚽'],
  ['Gaming', '🎮'],
  ['Surprise me', '🎉'],
];

const adultThemes: [string, string][] = [
  ['Minimal & elegant', '🤍'],
  ['Floral', '🌸'],
  ['Vintage piping', '🎀'],
  ['Glam & sparkle', '✨'],
  ['Favourite hobby', '🎨'],
  ['Sports', '⚽'],
  ['Funny / playful', '🎈'],
  ['Photo cake', '📷'],
  ['Classic', '🎂'],
  ['Surprise me', '🎉'],
];

const seniorThemes: [string, string][] = [
  ['Classic elegance', '🎂'],
  ['Garden & flowers', '🌷'],
  ['Family memories', '💕'],
  ['Favourite hobby', '🎨'],
  ['Vintage / nostalgic', '📻'],
  ['Gold & luxury', '✨'],
  ['Traditional', '🫖'],
  ['Photo cake', '📷'],
  ['Simple & understated', '🤍'],
  ['Surprise me', '🎉'],
];

const nonBirthdayThemes: Record<string, [string, string][]> = {
  Wedding: [
    ['Romantic floral', '🌷'],
    ['Classic white', '🤍'],
    ['Modern minimal', '✨'],
    ['Rustic', '🌿'],
    ['Luxury', '💎'],
    ['Bold colour', '🌈'],
  ],
  'Baby shower': [
    ['Teddy bear', '🧸'],
    ['Moon & stars', '🌙'],
    ['Pastel clouds', '☁️'],
    ['Cute animals', '🐣'],
    ['Floral', '🌸'],
    ['Gender reveal', '🎈'],
  ],
  Anniversary: [
    ['Romantic', '💕'],
    ['Classic floral', '🌹'],
    ['Minimalist', '🤍'],
    ['Elegant gold', '✨'],
    ['Photo memories', '📷'],
    ['Funny & personal', '🎉'],
  ],
  Engagement: [
    ['Romantic floral', '🌹'],
    ['White & gold', '💍'],
    ['Modern minimal', '🤍'],
    ['Pastel', '🌸'],
    ['Statement cake', '✨'],
    ['Personalised', '💕'],
  ],
  Graduation: [
    ['Cap & diploma', '🎓'],
    ['University colours', '🎨'],
    ['Modern', '✨'],
    ['Photo cake', '📷'],
    ['Favourite hobby', '🎮'],
    ['Custom design', '🎂'],
  ],
  Corporate: [
    ['Brand colours', '🎨'],
    ['Company logo', '🏢'],
    ['Elegant minimal', '🤍'],
    ['Milestone celebration', '🥂'],
    ['Product-inspired', '🎁'],
    ['Custom design', '✨'],
  ],
  Other: [
    ['Minimal & elegant', '🤍'],
    ['Floral', '🌸'],
    ['Colourful & fun', '🌈'],
    ['Statement cake', '✨'],
    ['Personalised', '💕'],
    ['Not sure yet', '💭'],
  ],
};

// Aryana's tier size rules & serving guidance (UK celebration / wedding portions per inch size)
const ALLOWED_SIZES_BY_TIERS: Record<'1' | '2' | '3' | '4', number[]> = {
  '1': [4, 6, 8, 10],
  '2': [4, 6, 8, 10],
  '3': [6, 8, 10, 12],
  '4': [6, 8, 10, 12],
};

const DEFAULT_SIZES_BY_TIERS: Record<'1' | '2' | '3' | '4', number[]> = {
  '1': [6],
  '2': [6, 8],
  '3': [6, 8, 10],
  '4': [6, 8, 10, 12],
};

const SERVINGS_BY_INCH: Record<number, { partyMin: number; partyMax: number; finger: number }> = {
  4: { partyMin: 6, partyMax: 8, finger: 10 },
  6: { partyMin: 12, partyMax: 15, finger: 20 },
  8: { partyMin: 24, partyMax: 28, finger: 35 },
  10: { partyMin: 38, partyMax: 42, finger: 55 },
  12: { partyMin: 55, partyMax: 60, finger: 80 },
};

const SPONGE_OPTIONS = ['Vanilla', 'Red Velvet', 'Chocolate'];
const BUTTERCREAM_OPTIONS = [
  'Vanilla',
  'Chocolate',
  'Salted Caramel',
  'Lemon',
  'Oreo',
  'Coffee',
];
const SAUCE_OPTIONS = ['Jam', 'Nutella', 'Caramel', 'Toffee', 'None'];
const DIETARY_OPTIONS = ['Vegetarian', 'Egg-free', 'No special requirements'];

interface StepDef {
  id: string;
  name: string;
  title: string;
  desc: string;
}

const STEPS: StepDef[] = [
  {
    id: 'occasion',
    name: 'Occasion',
    title: 'What are we celebrating?',
    desc: 'we bakes memories.',
  },
  {
    id: 'date-time',
    name: 'Date & time',
    title: 'When do you need your cake?',
    desc: 'Choose your event date and preferred time before designing your cake.',
  },
  {
    id: 'theme-personalisation',
    name: 'Theme & details',
    title: 'Theme & personalisation',
    desc: 'Choose a theme, design direction, preferred shape and personal touches.',
  },
  {
    id: 'size-tiers',
    name: 'Size & tiers',
    title: 'Cake size & tiers',
    desc: 'Select the number of tiers and the size of each tier in inches.',
  },
  {
    id: 'flavours-dietary',
    name: 'Flavours & dietary',
    title: 'Flavours & dietary',
    desc: 'Explore Aryana’s homemade sponges, buttercreams, optional sauces and dietary options.',
  },
  {
    id: 'handover',
    name: 'Collection or delivery',
    title: 'Collection or delivery?',
    desc: 'Collect from our Bramley, Leeds cakery or request delivery within Leeds.',
  },
  {
    id: 'contact',
    name: 'Your details',
    title: 'How can we reach you?',
    desc: 'So Aryana can confirm your design, availability and personalised quote.',
  },
  {
    id: 'review',
    name: 'Review & confirm',
    title: 'Your cake story, so far ♡',
    desc: 'Review all selected options, sizes, images and booking terms below.',
  },
];

function ukTodayParts(now = new Date()): [number, number, number] {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [y, m, d] = today.split('-').map(Number);
  return [y, m, d];
}

function getDateDaysFromToday(days: number, now = new Date()): string {
  const [year, month, day] = ukTodayParts(now);
  return new Date(Date.UTC(year, month - 1, day + days, 12)).toISOString().slice(0, 10);
}

function getDateMonthsFromToday(months: number, now = new Date()): string {
  const [year, month, day] = ukTodayParts(now);
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay, 12))
    .toISOString()
    .slice(0, 10);
}

function formatUkDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T12:00:00Z`));
}

function getTierLabel(index: number, total: number): string {
  if (total === 1) return 'Single tier';
  if (index === 0) return 'Top tier';
  if (index === total - 1) return 'Bottom tier';
  if (total === 3 && index === 1) return 'Middle tier';
  return `Tier ${index + 1}`;
}

function isSizeAllowedForTier(
  tierCount: '1' | '2' | '3' | '4',
  tierIndex: number,
  size: number
): boolean {
  const pool = ALLOWED_SIZES_BY_TIERS[tierCount];
  if (!pool.includes(size)) return false;

  if (tierCount === '1') return true;
  if (tierCount === '2') {
    // Strictly increasing: top tier < bottom tier (4/6/8 top, 6/8/10 bottom)
    if (tierIndex === 0) return size <= 8;
    return size >= 6;
  }
  if (tierCount === '3') {
    // Strictly increasing from [6, 8, 10, 12]: top 6|8, middle 8|10, bottom 10|12
    if (tierIndex === 0) return size === 6 || size === 8;
    if (tierIndex === 1) return size === 8 || size === 10;
    return size === 10 || size === 12;
  }
  // 4 tiers from [6, 8, 10, 12]: allow non-decreasing stacks, any size in pool is possible
  return true;
}

function adjustTierSizes(
  tierCount: '1' | '2' | '3' | '4',
  currentSizes: number[],
  changedIndex: number,
  newSize: number
): number[] {
  const pool = ALLOWED_SIZES_BY_TIERS[tierCount];
  const next = [...currentSizes];
  next[changedIndex] = newSize;

  if (tierCount === '1') return [newSize];

  if (tierCount === '2') {
    if (changedIndex === 0) {
      if (next[1] <= newSize) {
        const bigger = pool.find((s) => s > newSize);
        next[1] = bigger ?? pool[pool.length - 1];
      }
    } else {
      if (next[0] >= newSize) {
        const smaller = [...pool].reverse().find((s) => s < newSize);
        next[0] = smaller ?? pool[0];
      }
    }
    return next;
  }

  if (tierCount === '3') {
    // Keep strictly increasing top < middle < bottom from [6, 8, 10, 12]
    const combos: [number, number, number][] = [
      [6, 8, 10],
      [6, 8, 12],
      [6, 10, 12],
      [8, 10, 12],
    ];
    if (next[0] < next[1] && next[1] < next[2]) {
      return next;
    }
    // Find closest valid combo that preserves the newly chosen tier size
    const matching = combos.filter((c) => c[changedIndex] === newSize);
    if (matching.length === 0) return next;
    let best = matching[0];
    let bestDist = Infinity;
    for (const c of matching) {
      const dist =
        Math.abs(c[0] - currentSizes[0]) +
        Math.abs(c[1] - currentSizes[1]) +
        Math.abs(c[2] - currentSizes[2]);
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    return [...best];
  }

  // 4 tiers: keep non-decreasing top <= t2 <= t3 <= bottom
  for (let i = changedIndex - 1; i >= 0; i -= 1) {
    if (next[i] > next[i + 1]) next[i] = next[i + 1];
  }
  for (let i = changedIndex + 1; i < next.length; i += 1) {
    if (next[i] < next[i - 1]) next[i] = next[i - 1];
  }
  return next;
}

function getMatchingGalleryCakes(occasion: string, theme: string, birthdayFor: string): CakeImage[] {
  const t = theme.toLowerCase();
  const occ = occasion.toLowerCase();

  const scoreCake = (cake: CakeImage): number => {
    let score = 0;
    const text = `${cake.id} ${cake.title} ${cake.alt} ${cake.category}`.toLowerCase();

    if (t) {
      if (t.includes('dino') && text.includes('dinosaur')) score += 10;
      if ((t.includes('princess') || t.includes('fairy')) && text.includes('princess')) score += 10;
      if ((t.includes('butterfl') || t.includes('flower') || t.includes('floral') || t.includes('garden')) && (text.includes('butterfly') || text.includes('floral') || text.includes('rose'))) score += 8;
      if ((t.includes('gam') || t.includes('car') || t.includes('racing')) && text.includes('gaming')) score += 10;
      if ((t.includes('vintage') || t.includes('pink') || t.includes('bow') || t.includes('pastel')) && text.includes('pink-bow')) score += 8;
      if ((t.includes('romantic') || t.includes('love') || t.includes('heart')) && text.includes('heart')) score += 9;
      if ((t.includes('modern') || t.includes('minimal') || t.includes('classic white')) && (text.includes('monochrome') || text.includes('floral-wedding'))) score += 8;
      if ((t.includes('gold') || t.includes('luxury') || t.includes('glam') || t.includes('grand') || t.includes('statement')) && text.includes('blue-gold')) score += 9;
      if ((t.includes('classic') || t.includes('chocolate') || t.includes('fun')) && text.includes('chocolate')) score += 7;
    }

    if (occ === 'wedding' && cake.category === 'Wedding') score += 6;
    if (occ === 'birthday' && birthdayFor === 'Child' && cake.category === 'Kids') score += 5;
    if (occ === 'birthday' && birthdayFor !== 'Child' && cake.category === 'Birthday') score += 4;
    if ((occ === 'anniversary' || occ === 'engagement') && (text.includes('heart') || text.includes('floral'))) score += 5;
    if (occ === 'baby shower' && (text.includes('butterfly') || text.includes('pink-bow'))) score += 5;
    if ((occ === 'corporate' || occ === 'graduation') && (text.includes('blue-gold') || text.includes('monochrome'))) score += 4;

    return score;
  };

  const ranked = [...cakes].sort((a, b) => scoreCake(b) - scoreCake(a));
  const strongMatches = ranked.filter((c) => scoreCake(c) > 0);
  return strongMatches.length >= 3 ? strongMatches.slice(0, 6) : ranked.slice(0, 6);
}

export function InteractiveOrderPreview({ onLock }: { onLock?: () => void }) {
  const [state, setState] = useState<FormState>(INITIAL_STATE);
  const [current, setCurrent] = useState(0);
  const [finished, setFinished] = useState(false);
  const [stepError, setStepError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [showAllGallery, setShowAllGallery] = useState(false);
  const [minStandardDate, setMinStandardDate] = useState('');
  const [weddingLeadDate, setWeddingLeadDate] = useState('');

  const isFirstRender = useRef(true);
  const imagesRef = useRef<UploadedImage[]>([]);

  useEffect(() => {
    const syncDates = () => {
      setMinStandardDate(getDateDaysFromToday(5));
      setWeddingLeadDate(getDateMonthsFromToday(2));
    };
    syncDates();
    const timer = window.setInterval(syncDates, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    imagesRef.current = state.images;
  }, [state.images]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url));
    };
  }, []);

  const safeCurrent = Math.max(0, Math.min(current, STEPS.length - 1));
  const step = STEPS[safeCurrent];

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [safeCurrent, finished]);

  const isWeddingShortNotice = Boolean(
    state.occasion === 'Wedding' &&
      state.date &&
      weddingLeadDate &&
      state.date < weddingLeadDate
  );

  const isDateTooSoon = Boolean(
    state.date && minStandardDate && state.date < minStandardDate
  );

  const servingSummary = useMemo(() => {
    if (
      state.tierCount === '' ||
      state.tierCount === '5+' ||
      state.tierSizes.length === 0
    ) {
      return null;
    }
    let partyMin = 0;
    let partyMax = 0;
    let finger = 0;
    for (const inch of state.tierSizes) {
      const s = SERVINGS_BY_INCH[inch];
      if (s) {
        partyMin += s.partyMin;
        partyMax += s.partyMax;
        finger += s.finger;
      }
    }
    return { partyMin, partyMax, finger };
  }, [state.tierCount, state.tierSizes]);

  const matchingGallery = useMemo(
    () => getMatchingGalleryCakes(state.occasion, state.theme || state.customTheme, state.birthdayFor),
    [state.occasion, state.theme, state.customTheme, state.birthdayFor]
  );

  const visibleGallery = showAllGallery ? cakes : matchingGallery;

  const handleSelect = (field: keyof FormState, value: string) => {
    setStepError('');
    setState((prev) => {
      const nextState = { ...prev, [field]: value };
      if (field === 'occasion') {
        nextState.theme = '';
        nextState.customTheme = '';
        nextState.designApproach = '';
        nextState.selectedExamples = [];
        nextState.occasionSub = '';
      } else if (field === 'birthdayFor') {
        nextState.theme = '';
        nextState.childFor = '';
      } else if (field === 'childFor') {
        nextState.theme = '';
      } else if (field === 'handover' && value !== 'Delivery') {
        nextState.postcode = '';
        nextState.address = '';
        nextState.deliveryNotes = '';
      }
      return nextState;
    });
  };

  const handleSelectTierCount = (value: TierChoice) => {
    setStepError('');
    setState((prev) => ({
      ...prev,
      tierCount: value,
      tierSizes:
        value === '1' || value === '2' || value === '3' || value === '4'
          ? [...DEFAULT_SIZES_BY_TIERS[value]]
          : [],
    }));
  };

  const handleSelectTierSize = (tierIndex: number, size: number) => {
    if (
      state.tierCount !== '1' &&
      state.tierCount !== '2' &&
      state.tierCount !== '3' &&
      state.tierCount !== '4'
    ) {
      return;
    }
    const count = state.tierCount;
    setState((prev) => ({
      ...prev,
      tierSizes: adjustTierSizes(count, prev.tierSizes, tierIndex, size),
    }));
  };

  const handleToggleExample = (cakeId: string) => {
    setState((prev) => {
      const exists = prev.selectedExamples.includes(cakeId);
      return {
        ...prev,
        selectedExamples: exists
          ? prev.selectedExamples.filter((id) => id !== cakeId)
          : [...prev.selectedExamples, cakeId],
      };
    });
  };

  const handleMultiToggle = (label: string) => {
    setState((prev) => {
      if (label === 'No special requirements') {
        return { ...prev, dietary: ['No special requirements'] };
      }
      const filtered = prev.dietary.filter((x) => x !== 'No special requirements');
      const exists = filtered.includes(label);
      return {
        ...prev,
        dietary: exists
          ? filtered.filter((x) => x !== label)
          : [...filtered, label],
      };
    });
  };

  const handleFieldChange = (field: keyof FormState, value: string) => {
    setStepError('');
    setState((prev) => ({ ...prev, [field]: value }));
  };

  const handleImageUpload = (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    const failures: string[] = [];
    const added: UploadedImage[] = [];

    for (const file of list) {
      if (state.images.length + added.length >= 3) {
        failures.push('Maximum 3 images.');
        break;
      }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        failures.push(`${file.name} is not a supported image.`);
        continue;
      }
      if (file.size > 8 * 1024 * 1024) {
        failures.push(`${file.name} is over 8 MB.`);
        continue;
      }
      added.push({ name: file.name, url: URL.createObjectURL(file) });
    }

    if (added.length > 0) {
      setState((prev) => ({ ...prev, images: [...prev.images, ...added] }));
    }
    setUploadError(failures.join(' '));
  };

  const handleRemoveImage = (index: number) => {
    setState((prev) => {
      const target = prev.images[index];
      if (target) URL.revokeObjectURL(target.url);
      return {
        ...prev,
        images: prev.images.filter((_, i) => i !== index),
      };
    });
    setUploadError('');
  };

  const handleReset = () => {
    state.images.forEach((img) => URL.revokeObjectURL(img.url));
    setState(INITIAL_STATE);
    setCurrent(0);
    setFinished(false);
    setStepError('');
    setUploadError('');
    setShowAllGallery(false);
  };

  const validateCurrentStep = (): string | null => {
    if (step.id === 'date-time') {
      if (state.date && minStandardDate && state.date < minStandardDate) {
        return 'Please select a date at least 5 days from today.';
      }
    }
    if (step.id === 'contact') {
      if (!state.name.trim()) {
        return 'Please enter your full name so Aryana can get in touch.';
      }
      if (!state.phone.trim() || state.phone.replace(/\D/g, '').length < 7) {
        return 'Please enter a valid contact phone number.';
      }
    }
    return null;
  };

  const handleNext = () => {
    setStepError('');
    const err = validateCurrentStep();
    if (err) {
      setStepError(err);
      return;
    }
    if (step.id === 'review') {
      if (finished) {
        handleReset();
        return;
      }
      setFinished(true);
      return;
    }
    setCurrent((c) => Math.min(STEPS.length - 1, c + 1));
  };

  const handleBack = () => {
    setStepError('');
    setCurrent((c) => Math.max(0, c - 1));
    setFinished(false);
  };

  const handleJump = (index: number) => {
    if (index <= safeCurrent) {
      setStepError('');
      setCurrent(index);
      setFinished(false);
    }
  };

  const handleEdit = (stepId: string) => {
    const idx = STEPS.findIndex((s) => s.id === stepId);
    if (idx >= 0) {
      setStepError('');
      setCurrent(idx);
      setFinished(false);
    }
  };

  const renderNotice = (kind: '' | 'warm' | 'pink', content: React.ReactNode) => (
    <div className={`notice ${kind}`}>
      <span aria-hidden="true">
        {kind === 'warm' ? (
          <AlertCircle size={16} />
        ) : kind === 'pink' ? (
          <Heart size={16} />
        ) : (
          <Check size={16} />
        )}
      </span>
      <div>{content}</div>
    </div>
  );

  const renderHeading = (label: string, desc?: string) => (
    <>
      <div className="section-label">{label}</div>
      {desc && <p className="hint">{desc}</p>}
    </>
  );

  const renderField = (
    key: keyof FormState,
    label: string,
    placeholder = '',
    opt: {
      optional?: boolean;
      required?: boolean;
      area?: boolean;
      rows?: number;
      type?: string;
      min?: string;
      autocomplete?: string;
      help?: string;
    } = {}
  ) => (
    <div className="field">
      <label htmlFor={key}>
        {label}
        {opt.required && <span className="req" aria-hidden="true">*</span>}
        {opt.optional && <span className="optional"> (optional)</span>}
      </label>
      {opt.area ? (
        <textarea
          id={key}
          value={String(state[key] ?? '')}
          onChange={(e) => handleFieldChange(key, e.target.value)}
          placeholder={placeholder}
          rows={opt.rows || 3}
          required={opt.required}
        />
      ) : (
        <input
          id={key}
          type={opt.type || 'text'}
          value={String(state[key] ?? '')}
          onChange={(e) => handleFieldChange(key, e.target.value)}
          placeholder={placeholder}
          min={opt.min}
          autoComplete={opt.autocomplete}
          required={opt.required}
        />
      )}
      {opt.help && <div className="help">{opt.help}</div>}
    </div>
  );

  const renderChoices = (
    field: keyof FormState,
    items: [string, string, string, string?][],
    { classes = '', compact = false }: { classes?: string; compact?: boolean } = {}
  ) => (
    <div className={`choices ${classes}`}>
      {items.map(([value, emoji, label, extra]) => {
        const selected = state[field] === value;
        return (
          <button
            key={value}
            type="button"
            className={`choice ${compact ? 'compact' : ''} ${selected ? 'selected' : ''}`}
            onClick={() => handleSelect(field, value)}
            aria-pressed={selected}
          >
            <span className="emoji" aria-hidden="true">
              {emoji}
            </span>
            <span className="choice-text">
              {label}
              {extra && (
                <small style={{ display: 'block', fontWeight: 500, marginTop: 4 }}>
                  {extra}
                </small>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderChips = (
    field: keyof FormState,
    labels: string[],
    multi = false
  ) => (
    <div className="chip-wrap">
      {labels.map((label) => {
        const selected = multi
          ? state.dietary.includes(label)
          : state[field] === label;
        return (
          <button
            key={label}
            type="button"
            className={`chip ${selected ? 'selected' : ''}`}
            onClick={() =>
              multi ? handleMultiToggle(label) : handleSelect(field, label)
            }
            aria-pressed={selected}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  const renderReadable = (value: React.ReactNode) => {
    if (
      value == null ||
      value === '' ||
      (Array.isArray(value) && value.length === 0)
    ) {
      return <span className="summary-empty">Not selected</span>;
    }
    if (Array.isArray(value)) {
      return value.join(', ');
    }
    return value;
  };

  const renderReviewGroup = (
    id: string,
    title: string,
    items: [string, React.ReactNode][]
  ) => (
    <div className="review-card">
      <div className="review-top">
        <h3>{title}</h3>
        <button type="button" onClick={() => handleEdit(id)}>
          Edit ↗
        </button>
      </div>
      <dl>
        {items.map(([label, val]) => (
          <div key={label} style={{ display: 'contents' }}>
            <dt>{label}</dt>
            <dd>{renderReadable(val)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );

  const renderStepBody = () => {
    switch (step.id) {
      /* STEP 1: OCCASION */
      case 'occasion':
        return (
          <>
            {renderHeading(
              '01 / THE CELEBRATION',
              'First, choose the occasion. The following steps will adapt automatically.'
            )}
            {renderChoices('occasion', occasionChoices)}
            <div className="gap">
              {renderNotice(
                'pink',
                <>
                  <b>Interactive preview:</b> Choose Birthday, Wedding or any other
                  occasion to explore how the dates, themes, personalisation and cake
                  options adapt automatically.
                </>
              )}
            </div>
          </>
        );

      /* STEP 2: EVENT DATE & PREFERRED TIME */
      case 'date-time':
        return (
          <>
            {renderHeading(
              '02 / EVENT DATE & PREFERRED TIME',
              'Let us know when your celebration is taking place before we design your cake.'
            )}
            {renderNotice(
              state.occasion === 'Wedding' ? 'pink' : '',
              state.occasion === 'Wedding' ? (
                <>
                  <b>Wedding cake notice:</b> Wedding cakes require{' '}
                  <b>2 months’ advance notice</b>, and standard bespoke orders require at
                  least <b>5 days’ notice</b>. All dates and times remain subject to
                  Aryana’s confirmation.
                </>
              ) : (
                <>
                  <b>Advance notice:</b> Please choose a date at least{' '}
                  <b>5 days in advance</b> (earlier dates are disabled). All dates and
                  times remain subject to Aryana’s confirmation.
                </>
              )
            )}

            <div className="gap">
              {renderField('date', 'Event date', '', {
                type: 'date',
                min: minStandardDate,
                help:
                  state.occasion === 'Wedding'
                    ? 'Earlier dates within 5 days are disabled. Wedding cakes usually require 2 months’ notice.'
                    : 'Earliest selectable date is 5 days from today.',
              })}
            </div>

            {isDateTooSoon && (
              <div className="step-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>
                  Bespoke cakes require at least 5 days’ advance notice. Please pick a
                  later date.
                </span>
              </div>
            )}

            {isWeddingShortNotice && !isDateTooSoon && (
              <div className="gap">
                {renderNotice(
                  'warm',
                  <>
                    <b>Short-notice wedding enquiry:</b> We usually need 2 months for
                    wedding cakes, but please contact us — we might still be able to
                    help!{' '}
                    <a
                      href={WHATSAPP_WEDDING_URL}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        color: 'var(--berry)',
                        fontWeight: 700,
                        textDecoration: 'underline',
                      }}
                    >
                      Message us on WhatsApp ({WHATSAPP_NUMBER_DISPLAY})
                    </a>
                    .
                  </>
                )}
              </div>
            )}

            <div className="gap">
              {renderHeading(
                'PREFERRED COLLECTION TIME (11 AM–3 PM)',
                'Select your preferred time slot between 11:00 AM and 3:00 PM.'
              )}
              {renderChips('preferredTime', COLLECTION_TIME_SLOTS)}
              <div className="help" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10 }}>
                <Clock size={13} aria-hidden="true" />
                <span>
                  Collection hours are 11 AM–3 PM. Dates and times remain subject to
                  Aryana’s confirmation.
                </span>
              </div>
            </div>
          </>
        );

      /* STEP 3: THEME & PERSONALISATION */
      case 'theme-personalisation': {
        const kind = state.occasion || 'Other';
        const isBirthday = kind === 'Birthday';

        let themeList: [string, string][];
        if (isBirthday) {
          if (state.birthdayFor === 'Child') {
            if (state.childFor === 'Girl') {
              themeList = kidThemeGirl;
            } else if (state.childFor === 'Boy') {
              themeList = kidThemeBoy;
            } else {
              themeList = Array.from(
                new Map([...kidThemeBoy, ...kidThemeGirl].map((i) => [i[0], i])).values()
              );
            }
          } else if (state.birthdayFor === 'Older adult') {
            themeList = seniorThemes;
          } else {
            themeList = adultThemes;
          }
        } else {
          themeList = nonBirthdayThemes[kind] || nonBirthdayThemes.Other;
        }

        const hasSelectedTheme = Boolean(state.theme || state.customTheme.trim());

        return (
          <>
            <div className="tag">♡ {kind}</div>

            {/* Occasion-specific personal details */}
            {isBirthday ? (
              <>
                {renderHeading(
                  'ABOUT THE BIRTHDAY PERSON',
                  'Tell us who we’re celebrating so we can suggest themes and personalise the cake.'
                )}
                {renderChoices('birthdayFor', [
                  ['Child', '🧸', 'Child', 'Little birthday magic'],
                  ['Adult', '🎉', 'Adult', 'A stylish celebration'],
                  ['Older adult', '🌷', 'Older adult', 'A milestone to treasure'],
                ])}

                {state.birthdayFor === 'Child' && (
                  <div className="gap">
                    {renderHeading(
                      'THEME SUGGESTIONS FOR',
                      'Helps tailor theme suggestions — every theme remains open to everyone.'
                    )}
                    {renderChoices('childFor', [
                      ['Boy', '🚀', 'Boy'],
                      ['Girl', '🦋', 'Girl'],
                      ['Any', '🌈', 'No preference'],
                    ])}
                  </div>
                )}

                <div className="grid two gap">
                  {renderField('birthdayName', 'Birthday person’s name', 'e.g. Oliver', {
                    optional: true,
                  })}
                  {renderField('birthdayAge', 'Age they’re turning', 'e.g. 7, 30, 80', {
                    optional: true,
                    type: 'number',
                  })}
                </div>
              </>
            ) : (
              <>
                {renderHeading('CELEBRATION DETAILS', `Personal details for your ${kind.toLowerCase()}.`)}
                {kind === 'Wedding' && (
                  <>
                    <div className="grid two">
                      {renderField('occasionName', 'Couple’s names', 'e.g. Sara & Ali', {
                        optional: true,
                      })}
                      {renderField(
                        'weddingVenue',
                        'Venue / reception location',
                        'Where will the cake be displayed?',
                        { optional: true }
                      )}
                    </div>
                    <div className="gap">
                      {renderHeading('WEDDING STYLE')}
                      {renderChips('occasionSub', [
                        'Traditional',
                        'Modern',
                        'Intimate / small',
                        'Large celebration',
                        'Not sure yet',
                      ])}
                    </div>
                  </>
                )}

                {kind === 'Baby shower' && (
                  <>
                    {renderChips('occasionSub', [
                      'Baby shower',
                      'Gender reveal',
                      'Welcome baby',
                      'Not sure',
                    ])}
                    <div className="gap">
                      {renderField(
                        'occasionName',
                        'Name(s) to celebrate',
                        'Parent(s) or baby name, if you wish',
                        { optional: true }
                      )}
                    </div>
                  </>
                )}

                {kind === 'Corporate' && (
                  <>
                    <div className="grid two">
                      {renderField('company', 'Company / organisation', 'Business name', {
                        optional: true,
                      })}
                      {renderField('occasionName', 'Event name', 'e.g. 10th anniversary', {
                        optional: true,
                      })}
                    </div>
                    <div className="gap">
                      {renderHeading('BRANDING ON THE CAKE')}
                      {renderChips('logoCake', [
                        'Logo cake',
                        'Brand colours',
                        'No branding',
                        'Not sure yet',
                      ])}
                    </div>
                  </>
                )}

                {(kind === 'Anniversary' || kind === 'Engagement') && (
                  <div className="grid two">
                    {renderField('occasionName', 'Names to celebrate', 'e.g. Sara & Ali', {
                      optional: true,
                    })}
                    {renderField('milestone', 'Milestone / year', 'e.g. 25 years', {
                      optional: true,
                    })}
                  </div>
                )}

                {kind === 'Graduation' && (
                  <div className="grid two">
                    {renderField('occasionName', 'Graduate’s name', 'Name', {
                      optional: true,
                    })}
                    {renderField('milestone', 'School / university', 'Name of institution', {
                      optional: true,
                    })}
                  </div>
                )}

                {kind === 'Other' && (
                  <div className="grid two">
                    {renderField('occasionName', 'Who are we celebrating?', 'Name or group', {
                      optional: true,
                    })}
                    {renderField(
                      'occasionSub',
                      'Type of occasion',
                      'e.g. retirement, congratulations',
                      { optional: true }
                    )}
                  </div>
                )}
              </>
            )}

            {/* Theme picker */}
            <div className="gap">
              {renderHeading(
                'CHOOSE A THEME',
                'Select a starting theme (or type your own) to unlock inspiration examples, photo uploads or design help.'
              )}
              {renderChoices(
                'theme',
                themeList.map(([v, e]) => [v, e, v]),
                { classes: 'two' }
              )}
              <div className="gap">
                {renderField(
                  'customTheme',
                  'Or describe your own theme / character idea',
                  'Tell us your dream theme — anything you imagine',
                  { optional: true }
                )}
              </div>
            </div>

            {/* 3 Design Options shown when a theme is selected */}
            {hasSelectedTheme && (
              <div className="design-mode-box fade-up">
                {renderHeading(
                  'HOW WOULD YOU LIKE TO DESIGN IT?',
                  `Great choice (${state.theme || state.customTheme.trim()}) — choose one of the three options below.`
                )}
                <div className="choices">
                  {(
                    [
                      {
                        value: 'examples' as DesignApproach,
                        title: 'See Our Examples',
                        desc: 'Browse matching cakes from our gallery for inspiration',
                        Icon: ImageIcon,
                      },
                      {
                        value: 'own-design' as DesignApproach,
                        title: 'I Have My Own Design',
                        desc: 'Upload your own reference photos',
                        Icon: Upload,
                      },
                      {
                        value: 'help-me' as DesignApproach,
                        title: 'Help Me Design It',
                        desc: 'Share your budget & let Aryana suggest a lovely cake',
                        Icon: Sparkles,
                      },
                    ] as const
                  ).map(({ value, title, desc, Icon }) => {
                    const selected = state.designApproach === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        className={`choice ${selected ? 'selected' : ''}`}
                        onClick={() => handleSelect('designApproach', value)}
                        aria-pressed={selected}
                      >
                        <span className="emoji" style={{ color: 'var(--berry)' }} aria-hidden="true">
                          <Icon size={21} />
                        </span>
                        <span className="choice-text">
                          {title}
                          <small style={{ display: 'block', fontWeight: 500, marginTop: 4 }}>
                            {desc}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Option 1: See Our Examples */}
                {state.designApproach === 'examples' && (
                  <div className="design-mode-panel fade-up">
                    <div className="gallery-picker-head">
                      <div>
                        <div className="section-label" style={{ marginBottom: 4 }}>
                          ARYANA CAKERY GALLERY INSPIRATION
                        </div>
                        <p className="hint" style={{ marginBottom: 0 }}>
                          Tap any cake photos you love to include them as inspiration in your
                          request.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="gallery-toggle-btn"
                        onClick={() => setShowAllGallery((prev) => !prev)}
                      >
                        {showAllGallery
                          ? 'Show matching examples'
                          : `Show all gallery (${cakes.length})`}
                      </button>
                    </div>
                    <div className="gallery-picker-grid">
                      {visibleGallery.map((cake) => {
                        const isPicked = state.selectedExamples.includes(cake.id);
                        return (
                          <button
                            key={cake.id}
                            type="button"
                            className={`gallery-pick-card ${isPicked ? 'selected' : ''}`}
                            onClick={() => handleToggleExample(cake.id)}
                            aria-pressed={isPicked}
                          >
                            <div className="gallery-pick-thumb">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/images/${cake.id}-small.webp`}
                                alt={cake.alt}
                                loading="lazy"
                              />
                              {isPicked && (
                                <span className="gallery-pick-badge" aria-hidden="true">
                                  <Check size={14} />
                                </span>
                              )}
                            </div>
                            <div className="gallery-pick-meta">
                              <strong>{cake.title}</strong>
                              <span>{cake.category}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {state.selectedExamples.length > 0 && (
                      <div className="help" style={{ marginTop: 10, fontWeight: 600, color: 'var(--berry)' }}>
                        {state.selectedExamples.length} gallery inspiration{' '}
                        {state.selectedExamples.length === 1 ? 'photo' : 'photos'} selected.
                      </div>
                    )}
                  </div>
                )}

                {/* Option 2: I Have My Own Design */}
                {state.designApproach === 'own-design' && (
                  <div className="design-mode-panel fade-up">
                    {renderHeading(
                      'UPLOAD REFERENCE IMAGES',
                      'Add up to 3 reference photos. In this preview they stay locally in your browser.'
                    )}
                    <label className="upload" htmlFor="images">
                      <span
                        style={{
                          display: 'inline-flex',
                          justifyContent: 'center',
                          color: 'var(--berry)',
                          marginBottom: 4,
                        }}
                      >
                        <Upload size={24} aria-hidden="true" />
                      </span>
                      <strong>Choose reference images</strong>
                      <span>JPG, PNG or WebP · maximum 8 MB each · up to 3 images</span>
                    </label>
                    <input
                      type="file"
                      id="images"
                      style={{ display: 'none' }}
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      onChange={(e) => {
                        handleImageUpload(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    {state.images.length > 0 && (
                      <div className="uploads" id="upload-items">
                        {state.images.map((image, i) => (
                          <div className="upload-item" key={`${image.name}-${i}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={image.url} alt="Uploaded cake reference" />
                            <span title={image.name}>{image.name}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(i)}
                              aria-label={`Remove ${image.name}`}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {uploadError && (
                      <p className="help" style={{ color: '#aa294c' }}>
                        {uploadError}
                      </p>
                    )}
                  </div>
                )}

                {/* Option 3: Help Me Design It */}
                {state.designApproach === 'help-me' && (
                  <div className="design-mode-panel fade-up">
                    {renderHeading(
                      'APPROXIMATE BUDGET',
                      'Share a rough budget and Aryana will suggest a lovely bespoke cake tailored to your theme.'
                    )}
                    {renderChips('budget', [
                      'Under £50',
                      '£50–£100',
                      '£100–£200',
                      '£200–£400',
                      '£400+',
                      'Open to suggestions',
                    ])}
                    <div style={{ marginTop: 14 }}>
                      {renderNotice(
                        'pink',
                        <>
                          <b>We’ll happily help you design it!</b> Tell us any favourite
                          colours or details below and Aryana will suggest ideas to match
                          your celebration and budget.
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Preferred Shape moved into this step */}
            <div className="gap">
              {renderHeading('PREFERRED SHAPE')}
              {renderChoices(
                'shape',
                [
                  ['Round', '⚪', 'Round'],
                  ['Square', '◻️', 'Square'],
                  ['Heart', '💗', 'Heart'],
                  ['Custom', '🌟', 'Custom'],
                ],
                { classes: 'four', compact: true }
              )}
            </div>

            {/* Personalisation details & Additional Notes */}
            <div className="gap">
              {renderHeading(
                'PERSONALISATION & NOTES',
                'Add colours, cake wording and any other personal touches.'
              )}
              <div className="grid two">
                {renderField(
                  'colours',
                  'Preferred colours',
                  'e.g. blush pink, ivory and gold',
                  { optional: true }
                )}
                {renderField(
                  'inscription',
                  'Cake inscription',
                  'e.g. Happy 8th Birthday, Mia! ♡',
                  { optional: true }
                )}
              </div>
              <div className="gap">
                {renderField(
                  'additionalNotes',
                  'Additional notes & design details',
                  'Favourite details, decorations, toppers, ribbons, flowers or anything else you imagine…',
                  { area: true, optional: true, rows: 3 }
                )}
              </div>
            </div>
          </>
        );
      }

      /* STEP 4: CAKE SIZE & TIERS */
      case 'size-tiers': {
        const numericTier =
          state.tierCount === '1' ||
          state.tierCount === '2' ||
          state.tierCount === '3' ||
          state.tierCount === '4'
            ? state.tierCount
            : null;

        return (
          <>
            {renderHeading(
              '04 / NUMBER OF TIERS',
              'Choose how many tiers you’d like, then pick the inch size for each tier.'
            )}

            <div className="choices">
              {(
                [
                  ['1', '🎂', '1 tier', '4", 6", 8" or 10"'],
                  ['2', '🍰', '2 tiers', '4", 6", 8" & 10"'],
                  ['3', '✨', '3 tiers', '6", 8", 10" & 12"'],
                  ['4', '👑', '4 tiers', '6", 8", 10" & 12"'],
                  ['5+', '💬', 'More than 4 tiers', 'Contact us on WhatsApp'],
                ] as [TierChoice, string, string, string][]
              ).map(([value, emoji, label, sub]) => {
                const selected = state.tierCount === value;
                return (
                  <button
                    key={value}
                    type="button"
                    className={`choice ${selected ? 'selected' : ''}`}
                    onClick={() => handleSelectTierCount(value)}
                    aria-pressed={selected}
                  >
                    <span className="emoji" aria-hidden="true">
                      {emoji}
                    </span>
                    <span className="choice-text">
                      {label}
                      <small style={{ display: 'block', fontWeight: 500, marginTop: 4 }}>
                        {sub}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Per-tier size builder for 1–4 tiers */}
            {numericTier && (
              <div className="tier-builder fade-up">
                <div className="gallery-picker-head">
                  <div>
                    <div className="section-label" style={{ marginBottom: 3 }}>
                      SELECT SIZE FOR EACH TIER (INCHES)
                    </div>
                    <p className="hint" style={{ marginBottom: 0 }}>
                      Tier combinations stay balanced so each lower tier supports the tier
                      above.
                    </p>
                  </div>
                  {numericTier === '4' &&
                    state.tierSizes.join(',') !== '6,8,10,12' && (
                      <button
                        type="button"
                        className="gallery-toggle-btn"
                        onClick={() =>
                          setState((prev) => ({
                            ...prev,
                            tierSizes: [6, 8, 10, 12],
                          }))
                        }
                      >
                        Reset to classic 6″ · 8″ · 10″ · 12″
                      </button>
                    )}
                </div>

                <div className="tier-builder-layout">
                  <div className="tier-rows">
                    {state.tierSizes.map((selectedInch, idx) => {
                      const pool = ALLOWED_SIZES_BY_TIERS[numericTier];
                      const tierInfo = SERVINGS_BY_INCH[selectedInch];
                      return (
                        <div className="tier-row" key={idx}>
                          <div className="tier-row-label">
                            <strong>{getTierLabel(idx, state.tierSizes.length)}</strong>
                            <span>
                              {selectedInch}″ · ~{tierInfo.partyMin}–{tierInfo.partyMax}{' '}
                              party slices
                            </span>
                          </div>
                          <div
                            className="tier-size-pills"
                            role="group"
                            aria-label={`${getTierLabel(idx, state.tierSizes.length)} size in inches`}
                          >
                            {pool.map((size) => {
                              const allowed = isSizeAllowedForTier(numericTier, idx, size);
                              const isSelected = selectedInch === size;
                              return (
                                <button
                                  key={size}
                                  type="button"
                                  className={`size-pill ${isSelected ? 'selected' : ''}`}
                                  disabled={!allowed}
                                  aria-pressed={isSelected}
                                  onClick={() => handleSelectTierSize(idx, size)}
                                >
                                  {size}″
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Live scaled cake silhouette */}
                  <div className="tier-preview-visual" aria-hidden="true">
                    <div className="tier-stack">
                      {state.tierSizes.map((inch, idx) => {
                        const widthPct = Math.round((inch / 12) * 88);
                        return (
                          <div
                            key={`${idx}-${inch}`}
                            className="tier-block"
                            style={{ width: `${Math.max(32, widthPct)}%` }}
                          >
                            {inch}″
                          </div>
                        );
                      })}
                    </div>
                    <div className="tier-board" />
                    <div className="tier-preview-caption">
                      {state.tierSizes.map((s) => `${s}″`).join(' + ')} stack
                    </div>
                  </div>
                </div>

                {/* Serving Guidance */}
                {servingSummary && (
                  <div className="serving-card" role="status">
                    <div className="serving-card-top">
                      <strong>Aryana’s Serving Guidance</strong>
                      <span className="serving-numbers">
                        Approx. {servingSummary.partyMin}–{servingSummary.partyMax} party
                        portions · up to {servingSummary.finger} finger portions
                      </span>
                    </div>
                    <p className="serving-sub">
                      Based on your selected{' '}
                      <strong>
                        {state.tierSizes.map((s) => `${s}″`).join(' + ')}
                      </strong>{' '}
                      {state.tierSizes.length === 1 ? 'cake' : 'tiered cake'} (standard 1″×2″
                      party slices or 1″×1″ wedding/finger slices). Aryana will help confirm
                      the ideal proportions for your celebration.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* More than 4 tiers -> Contact Us on WhatsApp */}
            {state.tierCount === '5+' && (
              <div className="whatsapp-card fade-up">
                <h4>Planning a grand 5+ tier cake?</h4>
                <p>
                  Cakes with more than 4 tiers require bespoke structural planning, venue
                  coordination and tailored serving guidance. Please message Aryana directly
                  on WhatsApp so we can plan your centrepiece together.
                </p>
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn whatsapp"
                >
                  <MessageCircle size={17} aria-hidden="true" />
                  <span>Contact Us on WhatsApp ({WHATSAPP_NUMBER_DISPLAY})</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </div>
            )}
          </>
        );
      }

      /* STEP 5: FLAVOURS & DIETARY REQUIREMENTS */
      case 'flavours-dietary':
        return (
          <>
            <div className="ingredients-note">
              <Sparkles
                size={18}
                style={{ color: 'var(--berry)', flexShrink: 0, marginTop: 2 }}
                aria-hidden="true"
              />
              <div>
                <strong>Freshly homemade with premium ingredients:</strong> Aryana’s
                homemade cakes are baked from scratch using carefully chosen premium
                ingredients, including <strong>fresh organic pineapple juice</strong> for an
                extra-soft, delicate crumb.
              </div>
            </div>

            <div className="gap">
              {renderHeading('SPONGE', 'Choose your sponge flavour from Aryana’s menu.')}
              {renderChips('sponge', SPONGE_OPTIONS)}
            </div>

            <div className="gap">
              {renderHeading('BUTTERCREAM', 'Choose your silky buttercream flavour.')}
              {renderChips('buttercream', BUTTERCREAM_OPTIONS)}
            </div>

            <div className="gap">
              {renderHeading(
                'OPTIONAL SAUCE',
                'Add a luscious filling drizzle or choose None.'
              )}
              {renderChips('sauce', SAUCE_OPTIONS)}
            </div>

            <div className="gap">
              {renderHeading(
                'DIETARY OPTIONS',
                'Select any dietary preference that applies.'
              )}
              {renderChips('dietary', DIETARY_OPTIONS, true)}
            </div>

            <div className="gap">
              {renderField(
                'allergies',
                'Allergy information',
                'Please list any allergies or intolerances we should know about',
                { area: true, optional: true, rows: 2 }
              )}
            </div>

            <div className="gap">
              {renderNotice(
                'warm',
                <>
                  <b>Allergen warning:</b> Please inform us of all allergies before booking.
                  Our kitchen handles common allergens (including gluten, dairy, eggs, soya
                  and nuts), so we cannot guarantee completely allergen-free cakes.
                  Suitability must always be confirmed directly with Aryana Cakery.
                </>
              )}
            </div>
          </>
        );

      /* STEP 6: COLLECTION OR DELIVERY */
      case 'handover':
        return (
          <>
            {renderHeading(
              '06 / COLLECTION OR DELIVERY',
              'Choose whether you’d like to collect your cake in Leeds or request local delivery.'
            )}

            <div className="choices two">
              {(
                [
                  {
                    value: 'Collection',
                    title: 'Collection',
                    desc: COLLECTION_ADDRESS,
                    Icon: Store,
                  },
                  {
                    value: 'Delivery',
                    title: 'Delivery',
                    desc: 'Leeds only · Additional delivery fees apply',
                    Icon: Truck,
                  },
                ] as const
              ).map(({ value, title, desc, Icon }) => {
                const selected = state.handover === value;
                return (
                  <button
                    key={value}
                    type="button"
                    className={`choice ${selected ? 'selected' : ''}`}
                    onClick={() => handleSelect('handover', value)}
                    aria-pressed={selected}
                  >
                    <span className="emoji" style={{ color: 'var(--berry)' }} aria-hidden="true">
                      <Icon size={22} />
                    </span>
                    <span className="choice-text">
                      {title}
                      <small style={{ display: 'block', fontWeight: 500, marginTop: 4 }}>
                        {desc}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>

            {state.handover === 'Collection' && (
              <div className="gap">
                {renderNotice(
                  '',
                  <>
                    <b>Collection from Aryana Cakery:</b> {COLLECTION_ADDRESS}. Collection
                    times are 11 AM–3 PM and are confirmed directly with Aryana once your
                    order is agreed.
                  </>
                )}
              </div>
            )}

            {state.handover === 'Delivery' && (
              <>
                <div className="gap">
                  {renderNotice(
                    'warm',
                    <>
                      <b>Leeds delivery only:</b> Delivery is available within Leeds only
                      and additional delivery fees apply. Availability and exact fee will be
                      confirmed by Aryana.
                    </>
                  )}
                </div>

                <div className="gap">
                  {renderField(
                    'address',
                    'Delivery street address',
                    'House number and street name'
                  )}
                </div>

                <div className="grid two gap">
                  {renderField('postcode', 'Delivery postcode', 'e.g. LS13 3EG')}
                  <div className="field">
                    <label htmlFor="preview-city">City</label>
                    <div className="locked-wrap">
                      <input
                        id="preview-city"
                        type="text"
                        value="Leeds"
                        readOnly
                        aria-readonly="true"
                        tabIndex={-1}
                      />
                      <Lock size={15} className="locked-icon" aria-hidden="true" />
                    </div>
                    <div className="help">Locked to Leeds (Leeds delivery only).</div>
                  </div>
                </div>

                <div className="gap">
                  {renderField(
                    'deliveryNotes',
                    'Delivery instructions',
                    'Access notes, venue contact or anything helpful for delivery',
                    { optional: true, area: true, rows: 2 }
                  )}
                </div>
              </>
            )}
          </>
        );

      /* STEP 7: CUSTOMER CONTACT DETAILS */
      case 'contact':
        return (
          <>
            {renderHeading(
              '07 / YOUR CONTACT DETAILS',
              'Name and phone number are required so Aryana can confirm pricing and availability.'
            )}
            <div className="grid two">
              {renderField('name', 'Full name', 'Your first and last name', {
                required: true,
                autocomplete: 'name',
              })}
              {renderField('phone', 'Phone number', 'Your contact number', {
                required: true,
                type: 'tel',
                autocomplete: 'tel',
              })}
            </div>
            <div className="gap">
              {renderField('email', 'Email address', 'you@example.com', {
                optional: true,
                type: 'email',
                autocomplete: 'email',
              })}
            </div>
            <div className="gap">
              {renderHeading('PREFERRED CONTACT METHOD')}
              {renderChips('contactMethod', [
                'WhatsApp',
                'Phone call',
                'Email',
                'No preference',
              ])}
            </div>
            <div className="gap">
              {renderNotice(
                'pink',
                <>
                  <b>Interactive preview only:</b> Your contact details stay in your browser
                  and are not transmitted or stored.
                </>
              )}
            </div>
          </>
        );

      /* STEP 8: FINAL REVIEW & ORDER CONFIRMATION */
      case 'review': {
        const isBirthday = state.occasion === 'Birthday';
        const pickedExampleCakes = cakes.filter((c) =>
          state.selectedExamples.includes(c.id)
        );
        const designApproachLabel =
          state.designApproach === 'examples'
            ? 'See Our Examples (from gallery)'
            : state.designApproach === 'own-design'
            ? 'I Have My Own Design (reference upload)'
            : state.designApproach === 'help-me'
            ? 'Help Me Design It'
            : '';

        const tierSummaryText =
          state.tierCount === '5+'
            ? 'More than 4 tiers (WhatsApp bespoke enquiry)'
            : state.tierCount && state.tierSizes.length > 0
            ? `${state.tierCount} ${state.tierCount === '1' ? 'tier' : 'tiers'} — ${state.tierSizes
                .map((s, i) => `${getTierLabel(i, state.tierSizes.length)}: ${s}″`)
                .join(' · ')}`
            : '';

        return (
          <>
            {renderNotice(
              'pink',
              <>
                <b>Interactive order preview:</b> Review every selected option below. You
                can click <b>Edit ↗</b> on any section to adjust details before finishing
                the preview.
              </>
            )}

            <div className="gap review-grid">
              {renderReviewGroup('occasion', 'Occasion', [
                ['Occasion', state.occasion],
              ])}

              {renderReviewGroup('date-time', 'Event Date & Preferred Time', [
                [
                  'Event date',
                  state.date ? (
                    <>
                      {formatUkDate(state.date)}
                      {isWeddingShortNotice && (
                        <span
                          style={{
                            display: 'block',
                            marginTop: 3,
                            color: '#9e365f',
                            fontSize: 11,
                          }}
                        >
                          Short-notice wedding date (under 2 months — subject to direct
                          confirmation)
                        </span>
                      )}
                    </>
                  ) : null,
                ],
                ['Preferred time (11 AM–3 PM)', state.preferredTime],
              ])}

              {renderReviewGroup('theme-personalisation', 'Theme & Personalisation', [
                ...(isBirthday
                  ? ([
                      ['Birthday group', state.birthdayFor],
                      ...(state.birthdayFor === 'Child'
                        ? ([['Child preference', state.childFor]] as [string, string][])
                        : []),
                      ['Birthday name', state.birthdayName],
                      ['Age turning', state.birthdayAge],
                    ] as [string, React.ReactNode][])
                  : ([
                      ['Celebrating', state.occasionName],
                      ...(state.occasion === 'Wedding'
                        ? ([['Venue', state.weddingVenue]] as [string, string][])
                        : []),
                      ...(state.occasion === 'Corporate'
                        ? ([
                            ['Company', state.company],
                            ['Branding', state.logoCake],
                          ] as [string, string][])
                        : []),
                      ...(state.occasionSub
                        ? ([['Style / type', state.occasionSub]] as [string, string][])
                        : []),
                      ...(state.milestone
                        ? ([['Milestone', state.milestone]] as [string, string][])
                        : []),
                    ] as [string, React.ReactNode][])),
                ['Theme', state.theme],
                ...(state.customTheme.trim()
                  ? ([['Custom theme', state.customTheme]] as [string, string][])
                  : []),
                ['Design option', designApproachLabel],
                ...(pickedExampleCakes.length > 0
                  ? ([
                      [
                        'Gallery inspiration',
                        <div className="review-thumbs" key="gallery-thumbs">
                          {pickedExampleCakes.map((c) => (
                            <span className="review-thumb" key={c.id}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={`/images/${c.id}-small.webp`} alt={c.title} />
                              <span>{c.title}</span>
                            </span>
                          ))}
                        </div>,
                      ],
                    ] as [string, React.ReactNode][])
                  : []),
                ...(state.images.length > 0
                  ? ([
                      [
                        'Reference photos',
                        <div className="review-thumbs" key="upload-thumbs">
                          {state.images.map((img, i) => (
                            <span className="review-thumb" key={`${img.name}-${i}`}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={img.url} alt={img.name} />
                              <span>{img.name}</span>
                            </span>
                          ))}
                        </div>,
                      ],
                    ] as [string, React.ReactNode][])
                  : []),
                ...(state.budget
                  ? ([['Approx. budget', state.budget]] as [string, string][])
                  : []),
                ['Preferred shape', state.shape],
                ['Preferred colours', state.colours],
                ['Cake inscription', state.inscription],
                ['Additional notes', state.additionalNotes],
              ])}

              {renderReviewGroup('size-tiers', 'Cake Size & Tiers', [
                ['Tiers & sizes', tierSummaryText],
                [
                  'Serving guidance',
                  servingSummary
                    ? `Approx. ${servingSummary.partyMin}–${servingSummary.partyMax} party portions (up to ${servingSummary.finger} finger portions)`
                    : state.tierCount === '5+'
                    ? 'Confirmed directly via WhatsApp'
                    : null,
                ],
              ])}

              {renderReviewGroup('flavours-dietary', 'Flavours & Dietary', [
                ['Sponge', state.sponge],
                ['Buttercream', state.buttercream],
                ['Optional sauce', state.sauce],
                ['Dietary options', state.dietary],
                ['Allergy notes', state.allergies],
              ])}

              {renderReviewGroup('handover', 'Collection / Delivery', [
                ['Method', state.handover],
                ...(state.handover === 'Collection'
                  ? ([['Collection address', COLLECTION_ADDRESS]] as [string, string][])
                  : []),
                ...(state.handover === 'Delivery'
                  ? ([
                      ['Street address', state.address],
                      ['Postcode', state.postcode.toUpperCase()],
                      ['City', 'Leeds'],
                      ...(state.deliveryNotes
                        ? ([['Delivery notes', state.deliveryNotes]] as [string, string][])
                        : []),
                    ] as [string, string][])
                  : []),
              ])}

              {renderReviewGroup('contact', 'Contact Details', [
                ['Full name', state.name],
                ['Phone number', state.phone],
                ['Email address', state.email],
                ['Preferred contact', state.contactMethod],
              ])}
            </div>

            {/* Order Confirmation & Payment Terms */}
            <div className="gap policy-box" role="note" aria-label="Order confirmation and payment terms">
              <div className="policy-box-head">
                <MapPin size={17} style={{ color: 'var(--berry)' }} aria-hidden="true" />
                <h3>Order Confirmation &amp; Payment</h3>
              </div>
              <ul className="policy-list">
                <li>
                  A <strong>50% non-refundable deposit</strong> is required to secure your
                  booking, subject to applicable consumer rights.
                </li>
                <li>
                  <strong>Aryana will contact you</strong> after receiving your request to
                  confirm the final price and arrange payment — no online payment is needed.
                </li>
                <li>
                  The <strong>remaining balance</strong> is payable in{' '}
                  <strong>cash on collection</strong>, or by the{' '}
                  <strong>day before delivery</strong>.
                </li>
                <li>
                  <strong>No changes are accepted</strong> after your booking is confirmed
                  and the deposit has been paid.
                </li>
                <li>
                  Because every cake is handmade to order,{' '}
                  <strong>
                    cakes may differ slightly from reference photos in colours, shapes and
                    decorations
                  </strong>
                  .
                </li>
                <li>
                  When collecting or receiving your cake, please{' '}
                  <strong>
                    inspect it carefully — including spelling, numbers and decorations —
                    before taking it
                  </strong>
                  .
                </li>
              </ul>
            </div>

            <div className="gap">
              <label className="checkline">
                <input
                  type="checkbox"
                  checked={state.agreement}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, agreement: e.target.checked }))
                  }
                />
                <span>
                  I have read the booking, deposit and cake inspection terms above and
                  understand this is an interactive preview (no live order is submitted).
                </span>
              </label>
            </div>

            {finished && (
              <div className="gap complete fade-up" role="status">
                <h3>Preview completed ♡</h3>
                <p>
                  That’s the full customer journey. No live request was sent. You can edit
                  any section above or restart the preview to try another occasion or tier
                  combination.
                </p>
              </div>
            )}
          </>
        );
      }

      default:
        return null;
    }
  };

  const isLast = step.id === 'review';

  return (
    <>
      <header className="top">
        <div className="topin">
          <div className="wordmark">
            aryana<small>C A K E R Y</small>
          </div>
          <div className="top-right">
            <div className="preview-pill">
              <i /> Interactive form preview · no orders sent
            </div>
            {onLock && (
              <button
                type="button"
                className="lock-btn"
                onClick={onLock}
                aria-label="Lock preview"
                title="Lock preview"
              >
                <Lock size={13} aria-hidden="true" />
                <span>Lock</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="wrap">
        <aside className="side" aria-label="Aryana Cakery brand panel">
          <div className="eyebrow">♡ Let&apos;s make it yours</div>
          <h1>
            Dream it.
            <br />
            <em>We&apos;ll cake it.</em>
          </h1>
          <p>
            A little imagination. A lot of love. Let&apos;s create a cake that&apos;s
            as special as your celebration.
          </p>
          <div className="cake-art" aria-hidden="true">
            <div className="plate" />
            <div className="base" />
            <div className="top-tier" />
            <div className="frosting1" />
            <div className="flower">✿</div>
            <div className="flower two">✿</div>
            <div className="candle" />
            <div className="flame">✦</div>
          </div>
          <div className="little">
            <div className="heart">♡</div>
            <div>
              <strong>Made with love, just for you</strong>
              <span>Explore every step to shape your perfect cake.</span>
            </div>
          </div>
          <div className="side-foot">
            Aryana Cakery · 314 Stanningley Road, Bramley, Leeds, LS13 3EG
          </div>
        </aside>

        <div>
          <section className="main" aria-label="Cake order request preview">
            <div className="head">
              <div className="head-upper">
                <span>YOUR CAKE STORY</span>
                <span id="stepcount" className="count">
                  Step {safeCurrent + 1} of {STEPS.length}
                </span>
              </div>
              <h2 id="steptitle">{step.title}</h2>
              <p id="stepdesc">{step.desc}</p>
              <nav id="progress" className="progress" aria-label="Form progress">
                {STEPS.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    title={s.name}
                    aria-label={`${s.name}${
                      i <= safeCurrent ? '' : ' (complete previous steps first)'
                    }`}
                    className={
                      i === safeCurrent ? 'active' : i < safeCurrent ? 'done' : ''
                    }
                    disabled={i > safeCurrent}
                    aria-current={i === safeCurrent ? 'step' : 'false'}
                    onClick={() => handleJump(i)}
                  />
                ))}
              </nav>
              <div className="steps-inline">
                <span>Choose your celebration</span>
                <b id="progress-name">{step.name}</b>
                <span>Review your request</span>
              </div>
            </div>

            <div
              key={step.id}
              className="form-body fade-up"
              id="form-body"
              aria-live="polite"
            >
              {renderStepBody()}

              {stepError && (
                <div className="step-error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{stepError}</span>
                </div>
              )}
            </div>

            <div className="foot">
              <button
                type="button"
                className="btn ghost"
                id="back"
                disabled={safeCurrent === 0}
                style={{ visibility: safeCurrent === 0 ? 'hidden' : 'visible' }}
                onClick={handleBack}
              >
                ← Back
              </button>
              <span className="caption">
                Your details stay on this page during the preview.
              </span>
              <button
                type="button"
                className="btn primary"
                id="next"
                onClick={handleNext}
              >
                {isLast ? (
                  finished ? (
                    'Restart preview ↻'
                  ) : (
                    'Finish preview ♡'
                  )
                ) : (
                  <>
                    Continue <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </div>
          </section>

          <p className="note-bottom">
            Design and question options are for business-owner review only. This
            offline preview does not transmit or save customer enquiries.
          </p>
        </div>
      </main>
    </>
  );
}
