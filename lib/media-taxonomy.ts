export const MEDIA_OCCASIONS = [
  'Birthday',
  'Wedding',
  'Anniversary',
  'Baby Shower',
  'Corporate',
  'Other',
] as const;

export type MediaOccasion = (typeof MEDIA_OCCASIONS)[number];

export const MEDIA_TIERS = ['1', '2', '3', '4', '5+'] as const;
export type MediaTiers = (typeof MEDIA_TIERS)[number];

export const MEDIA_GENDERS = ['Boy', 'Girl', 'Unisex'] as const;
export type MediaGender = (typeof MEDIA_GENDERS)[number];

export type TagGroupId =
  | 'birthday-themes'
  | 'characters-entertainment'
  | 'sports-hobbies'
  | 'cultural-country'
  | 'cultural-festivals'
  | 'age-groups';

export interface TagGroupMeta {
  id: TagGroupId;
  emoji: string;
  label: string;
  shortLabel: string;
}

export const TAG_GROUPS: TagGroupMeta[] = [
  {
    id: 'birthday-themes',
    emoji: '🎂',
    label: 'Birthday Themes',
    shortLabel: 'Themes',
  },
  {
    id: 'characters-entertainment',
    emoji: '🦸',
    label: 'Characters & Entertainment',
    shortLabel: 'Characters',
  },
  {
    id: 'sports-hobbies',
    emoji: '⚽',
    label: 'Sports & Hobbies',
    shortLabel: 'Sports & Hobbies',
  },
  {
    id: 'cultural-country',
    emoji: '🌍',
    label: 'Cultural & Country-Inspired Cakes',
    shortLabel: 'Cultural & Country',
  },
  {
    id: 'cultural-festivals',
    emoji: '🎊',
    label: 'Cultural Celebrations & Festivals',
    shortLabel: 'Festivals',
  },
  {
    id: 'age-groups',
    emoji: '👶',
    label: 'Age Groups',
    shortLabel: 'Age Groups',
  },
];

export interface PredefinedTagSeed {
  name: string;
  group: TagGroupId;
}

export const PREDEFINED_TAGS: PredefinedTagSeed[] = [
  // Birthday Themes
  { name: 'Princess', group: 'birthday-themes' },
  { name: 'Superhero', group: 'birthday-themes' },
  { name: 'Football', group: 'birthday-themes' },
  { name: 'Gaming', group: 'birthday-themes' },
  { name: 'Disney', group: 'birthday-themes' },
  { name: 'Dinosaurs', group: 'birthday-themes' },
  { name: 'Unicorn', group: 'birthday-themes' },
  // Characters & Entertainment
  { name: 'Spider-Man', group: 'characters-entertainment' },
  { name: 'Barbie', group: 'characters-entertainment' },
  { name: 'Frozen / Elsa', group: 'characters-entertainment' },
  { name: 'Paw Patrol', group: 'characters-entertainment' },
  { name: 'Bluey', group: 'characters-entertainment' },
  { name: 'Pokémon', group: 'characters-entertainment' },
  { name: 'Minecraft', group: 'characters-entertainment' },
  // Sports & Hobbies
  { name: 'Football', group: 'sports-hobbies' },
  { name: 'Cricket', group: 'sports-hobbies' },
  { name: 'Formula 1', group: 'sports-hobbies' },
  { name: 'Basketball', group: 'sports-hobbies' },
  { name: 'Dancing', group: 'sports-hobbies' },
  { name: 'Music', group: 'sports-hobbies' },
  { name: 'Cars & Racing', group: 'sports-hobbies' },
  // Cultural & Country-Inspired Cakes
  { name: 'British Cake 🇬🇧', group: 'cultural-country' },
  { name: 'Indian Cake 🇮🇳', group: 'cultural-country' },
  { name: 'Pakistani Cake 🇵🇰', group: 'cultural-country' },
  { name: 'Iranian / Persian Cake 🇮🇷', group: 'cultural-country' },
  { name: 'Afghan Cake 🇦🇫', group: 'cultural-country' },
  { name: 'Bangladeshi Cake 🇧🇩', group: 'cultural-country' },
  { name: 'Turkish Cake 🇹🇷', group: 'cultural-country' },
  // Cultural Celebrations & Festivals
  { name: 'Eid', group: 'cultural-festivals' },
  { name: 'Ramadan', group: 'cultural-festivals' },
  { name: 'Nowruz (Persian New Year)', group: 'cultural-festivals' },
  { name: 'Yalda Night', group: 'cultural-festivals' },
  { name: 'Diwali', group: 'cultural-festivals' },
  { name: 'Christmas', group: 'cultural-festivals' },
  { name: 'Chinese New Year', group: 'cultural-festivals' },
  // Age Groups
  { name: 'Baby', group: 'age-groups' },
  { name: 'Toddler', group: 'age-groups' },
  { name: 'Kids', group: 'age-groups' },
  { name: 'Teenager', group: 'age-groups' },
  { name: 'Adult', group: 'age-groups' },
  { name: 'Senior', group: 'age-groups' },
  { name: 'Milestone Birthday', group: 'age-groups' },
];

export interface GalleryCakeImage {
  url: string;
  storagePath: string;
  title?: string;
  alt: string;
}

export interface GalleryCakeRecord {
  id: string;
  title: string;
  alt: string;
  occasion: MediaOccasion;
  tiers: MediaTiers;
  gender: '' | MediaGender;
  tags: string[];
  images: GalleryCakeImage[];
  coverImageUrl: string;
  published: boolean;
  source: 'dashboard' | 'legacy';
  displayOrder: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GalleryTagRecord {
  id: string;
  name: string;
  slug: string;
  group: TagGroupId;
  isPredefined: boolean;
  visible: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiImageSeoSuggestion {
  title: string;
  alt: string;
}

export interface AiCakeSuggestion {
  occasion: '' | MediaOccasion;
  tiers: '' | MediaTiers;
  gender: '' | MediaGender;
  tags: string[];
  customTags: { name: string; group: TagGroupId }[];
  title: string;
  alt: string;
  imageSeo?: AiImageSeoSuggestion[];
  summary: string;
}

export function isGenderEligibleOccasion(occasion: string): boolean {
  return occasion === 'Birthday' || occasion === 'Baby Shower';
}

export function slugifyTag(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
  return cleaned || 'tag';
}

export function buildTagDocId(group: TagGroupId, name: string): string {
  const slug = slugifyTag(name);
  return `${group}--${slug}`.slice(0, 120);
}

export function normaliseTagKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getOrderedCakeImages(
  cake: Pick<GalleryCakeRecord, 'images' | 'coverImageUrl' | 'alt' | 'title'>
): GalleryCakeImage[] {
  const list = Array.isArray(cake.images) ? cake.images.filter((img) => img && img.url) : [];
  if (list.length === 0 && cake.coverImageUrl) {
    return [{ url: cake.coverImageUrl, storagePath: '', title: cake.title, alt: cake.alt }];
  }
  const coverIndex = list.findIndex((img) => img.url === cake.coverImageUrl);
  if (coverIndex <= 0) return list;
  const cover = list[coverIndex];
  return [cover, ...list.slice(0, coverIndex), ...list.slice(coverIndex + 1)];
}

export interface LegacyCakeSeed {
  id: string;
  title: string;
  alt: string;
  occasion: MediaOccasion;
  tiers: MediaTiers;
  gender: '' | MediaGender;
  tags: string[];
  coverImageUrl: string;
  displayOrder: number;
}

export const LEGACY_GALLERY_SEEDS: LegacyCakeSeed[] = [
  {
    id: 'legacy-pink-bow-cake',
    title: 'A little pink perfection',
    alt: 'Sculpted pink icing bows covering a round bespoke celebration cake at Aryana Cakery in Leeds',
    occasion: 'Birthday',
    tiers: '1',
    gender: 'Girl',
    tags: ['Adult', 'Teenager'],
    coverImageUrl: '/images/pink-bow-cake.webp',
    displayOrder: 1,
  },
  {
    id: 'legacy-floral-wedding-cake',
    title: 'Florals for your forever',
    alt: 'Tiered white wedding cake decorated with cascading white and blush pink flowers',
    occasion: 'Wedding',
    tiers: '3',
    gender: '',
    tags: [],
    coverImageUrl: '/images/floral-wedding-cake.webp',
    displayOrder: 2,
  },
  {
    id: 'legacy-dinosaur-birthday-cake',
    title: 'A dino-mite birthday',
    alt: 'Playful green dinosaur birthday cake wearing a yellow party hat',
    occasion: 'Birthday',
    tiers: '1',
    gender: 'Unisex',
    tags: ['Dinosaurs', 'Kids', 'Toddler'],
    coverImageUrl: '/images/dinosaur-birthday-cake.webp',
    displayOrder: 3,
  },
  {
    id: 'legacy-rose-heart-cake',
    title: 'Say it with roses',
    alt: 'White heart-shaped cake with vertical piped icing and red roses',
    occasion: 'Anniversary',
    tiers: '1',
    gender: '',
    tags: ['Adult'],
    coverImageUrl: '/images/rose-heart-cake.webp',
    displayOrder: 4,
  },
  {
    id: 'legacy-butterfly-celebration-cakes',
    title: 'A flutter of magic',
    alt: 'Two pastel first birthday cakes with purple butterflies and a decorative arch',
    occasion: 'Birthday',
    tiers: '1',
    gender: 'Girl',
    tags: ['Baby', 'Toddler', 'Milestone Birthday'],
    coverImageUrl: '/images/butterfly-celebration-cakes.webp',
    displayOrder: 5,
  },
  {
    id: 'legacy-princess-castle-cake',
    title: 'Once upon a birthday',
    alt: 'Pink and white castle birthday cake with turrets and a princess figure',
    occasion: 'Birthday',
    tiers: '2',
    gender: 'Girl',
    tags: ['Princess', 'Disney', 'Kids'],
    coverImageUrl: '/images/princess-castle-cake.webp',
    displayOrder: 6,
  },
  {
    id: 'legacy-blue-gold-celebration-cake',
    title: 'Something a little grand',
    alt: 'Royal blue celebration cake with gold detailing and blue flowers',
    occasion: 'Other',
    tiers: '2',
    gender: '',
    tags: ['Adult', 'Milestone Birthday'],
    coverImageUrl: '/images/blue-gold-celebration-cake.webp',
    displayOrder: 7,
  },
  {
    id: 'legacy-red-heart-cake',
    title: 'Made with a little love',
    alt: 'Red heart-shaped cake with piped borders and personalised writing',
    occasion: 'Anniversary',
    tiers: '1',
    gender: '',
    tags: ['Adult'],
    coverImageUrl: '/images/red-heart-cake.webp',
    displayOrder: 8,
  },
  {
    id: 'legacy-monochrome-wedding-cake',
    title: 'Modern love, in layers',
    alt: 'Elegant black and white tiered wedding cake with white floral decorations',
    occasion: 'Wedding',
    tiers: '3',
    gender: '',
    tags: [],
    coverImageUrl: '/images/monochrome-wedding-cake.webp',
    displayOrder: 9,
  },
  {
    id: 'legacy-chocolate-celebration-cake',
    title: 'For the chocolate lover',
    alt: 'Chocolate drip birthday cake decorated with chocolates and miniature drink bottles',
    occasion: 'Birthday',
    tiers: '1',
    gender: 'Unisex',
    tags: ['Adult', 'Milestone Birthday'],
    coverImageUrl: '/images/chocolate-celebration-cake.webp',
    displayOrder: 10,
  },
  {
    id: 'legacy-gaming-birthday-cake',
    title: 'Game on. Cake on.',
    alt: 'Colourful two-tier gaming-themed birthday cake with a car topper',
    occasion: 'Birthday',
    tiers: '2',
    gender: 'Boy',
    tags: ['Gaming', 'Cars & Racing', 'Kids'],
    coverImageUrl: '/images/gaming-birthday-cake.webp',
    displayOrder: 11,
  },
];

export function buildFallbackGalleryCakes(): GalleryCakeRecord[] {
  return LEGACY_GALLERY_SEEDS.map((seed) => ({
    id: seed.id,
    title: seed.title,
    alt: seed.alt,
    occasion: seed.occasion,
    tiers: seed.tiers,
    gender: seed.gender,
    tags: seed.tags,
    images: [{ url: seed.coverImageUrl, storagePath: '', alt: seed.alt }],
    coverImageUrl: seed.coverImageUrl,
    published: true,
    source: 'legacy',
    displayOrder: seed.displayOrder,
    createdBy: 'legacy',
  }));
}

export function buildDefaultTagRecords(): GalleryTagRecord[] {
  return PREDEFINED_TAGS.map((tag) => ({
    id: buildTagDocId(tag.group, tag.name),
    name: tag.name,
    slug: slugifyTag(tag.name),
    group: tag.group,
    isPredefined: true,
    visible: true,
    createdBy: 'system',
  }));
}
