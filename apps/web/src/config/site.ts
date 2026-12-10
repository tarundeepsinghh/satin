// Central brand + business configuration.
// TODO(owner): confirm every value marked TODO before launch.

const content = __SATIN_CONTENT__.site;

export const site = {
  name: 'Satin by Sukhmani',
  shortName: 'Satin',
  designerName: 'Sukhmani Kaur',
  tagline: content.tagline,
  description: content.description,
  locale: 'en_IN',
  lang: 'en-IN',

  email: content.email ?? null, // Hidden on the site until set (admin → Website → Site & SEO, or SITE_CONTENT_DEFAULTS)
  whatsappNumber: content.whatsappNumber, // international format, digits only
  instagramUrl: content.instagramUrl ?? undefined,
  instagramHandle: content.instagramHandle ?? undefined,
  location: undefined as { city: string; region: string; country: string } | undefined,

  /** Show catalogue prices from the Shopify import ("From ₹15,000"). */
  showPrices: content.showPrices,
  /** Design shown in the home hero. */
  heroDesign: __SATIN_CONTENT__.home.picks.hero[1][0],
  defaultCustomisationNote: content.defaultCustomisationNote,

  seo: {
    titleTemplate: content.seo.titleTemplate,
    defaultTitle: content.seo.defaultTitle,
    defaultDescription: content.seo.defaultDescription,
    twitterHandle: undefined as string | undefined,
  },

  nav: [
    { href: '/collections', label: 'Collections' },
    { href: '/custom-made', label: 'Custom Made' },
    { href: '/about', label: 'The Designer' },
    { href: '/contact', label: 'Contact' },
  ],
} as const;

// Hand techniques & fabrics that appear across the catalogue (used in the "Craft" section).
export const craft = content.craft;

// Enquiry form options — TODO(owner): confirm categories & budget bands.
export const outfitCategories = [
  'Bridal wear',
  'Lehenga',
  'Anarkali / Sharara / Suit',
  'Co-ord / Indo-western',
  'Saree / Dupatta',
  'Something else',
] as const;

export const budgetRanges = [
  'Not sure yet',
  'Under ₹10,000',
  '₹10,000 – ₹25,000',
  '₹25,000 – ₹50,000',
  '₹50,000 – ₹1,00,000',
  'Above ₹1,00,000',
] as const;

export const contactMethods = ['WhatsApp', 'Email', 'Phone'] as const;

export const formatPrice = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
