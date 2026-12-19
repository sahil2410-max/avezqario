import type { BlogArticle, SiteSettings } from '../types';
import { formatINR } from '../utils/commerce';
import {
  HERO_IMAGE,
  HOODIE_DARK_IMAGE,
  OVERSIZED_IMAGE,
  PRINTED_IMAGE,
  STORY_IMAGE,
} from './seedCatalog';

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: 'art-280-gsm-drape',
    slug: 'why-280-gsm-changes-how-a-tee-drapes',
    title: 'Why 280 GSM Changes How an Oversized Tee Drapes',
    category: 'Textile Craft',
    publishedAt: 'November 2025',
    readTime: '4 min read',
    excerpt:
      'Most lightweight jersey collapses against the collarbone. Here is why our studio mills custom 280 GSM combed cotton for crisp architectural structure.',
    image: OVERSIZED_IMAGE,
    imageAlt: 'AVEZQARIO heavyweight 280 GSM black oversized t-shirt showing clean shoulder drape',
    featured: true,
    body: [
      'A heavyweight tee does more than feel substantial in your hands—it holds space around the frame. Lightweight 160 to 180 GSM jerseys tend to cling unevenly across the chest and lose collar tension after half a dozen washes.',
      'For Collection 01, our atelier specified 280 GSM bio-washed ring-spun combed cotton knitted tightly enough to fall straight from a dropped shoulder seam without feeling stiff in warm Indian weather.',
      'Every neckline uses a dense 1.2-inch high-recovery rib collar reinforced with twin-needle topstitching so the silhouette frames the neck cleanly whether worn solo or layered beneath outerwear.',
    ],
  },
  {
    id: 'art-french-terry-layering',
    slug: 'engineered-460-gsm-french-terry',
    title: '460 GSM French Terry: Built for Substance Without Noise',
    category: 'Materials',
    publishedAt: 'October 2025',
    readTime: '5 min read',
    excerpt:
      'Double-lined stand-up hoods, zero dangling drawcords, and brushed interior loops tested for evening transit and studio warmth.',
    image: HOODIE_DARK_IMAGE,
    imageAlt: 'Close editorial portrait of the AVEZQARIO 460 GSM washed obsidian hoodie',
    body: [
      'Hoodies fail most often at the hood itself. Thin single-ply jersey folds flat behind the shoulders and distorts the neckline silhouette.',
      'By pairing a 460 GSM enzyme-washed cotton outer face with an uncompromised double-layer hood construction, each AVEZQARIO hoodie holds an intentional sculpted collar line.',
      'We eliminated external drawcords and metal aglets altogether, keeping the front pocket seam tucked neatly into the side panels so the garment reads minimalist from every angle.',
    ],
  },
  {
    id: 'art-monolith-prints',
    slug: 'inside-our-water-based-screenprints',
    title: 'Matte Ink & Architectural Gridlines: Our Screenprint Standard',
    category: 'Studio Process',
    publishedAt: 'October 2025',
    readTime: '3 min read',
    excerpt:
      'Why we reject heavy plastisol transfers in favor of breathable water-based inks cured directly into combed cotton fibers.',
    image: PRINTED_IMAGE,
    imageAlt: 'AVEZQARIO cream printed oversized tee with charcoal architectural graphic',
    body: [
      'Thick plastisol prints sit on top of fabric like a plastic sheet—trapping heat against the chest and cracking along fold lines within a season.',
      'Our graphic editions use fine-mesh water-based pigment inks that bond into the top yarn layer of 260 GSM and 270 GSM cream jersey, leaving a soft handfeel you barely register to the touch.',
      'Tonal charcoal linework lets the typography and structural grid patina naturally alongside the cotton rather than peeling away.',
    ],
  },
  {
    id: 'art-indian-streetwear-proportions',
    slug: 'proportion-study-drop-shoulder-pattern',
    title: 'Proportion Study: Balancing Chest Width & Sleeve Length',
    category: 'Fit & Pattern',
    publishedAt: 'September 2025',
    readTime: '4 min read',
    excerpt:
      'Sizing up a regular tee never creates a true boxy fit. Pattern blocks must be drafted from the shoulder slope outward.',
    image: STORY_IMAGE,
    imageAlt: 'AVEZQARIO pattern table with fabric bolts and finished heavyweight hoodies',
    body: [
      'When customers buy two sizes up in a conventional slim tee, the body length turns tunic-long while the collar gaps awkwardly at the collarbone.',
      'Our boxy block widens the across-shoulder measurement and deepens the armhole drop while moderating vertical body length so the hem lands cleanly around the mid-hip.',
      'Paired with a wider half-sleeve hitting right above the elbow crease, the silhouette delivers balanced streetwear geometry straight out of the parcel.',
    ],
  },
];

export const HERO_BANNER_IMAGE = HERO_IMAGE;

export interface FaqEntry {
  id: string;
  category: 'Shipping' | 'Sizing & Care' | 'Orders & Payment' | 'Returns';
  question: string;
  answer: string;
}

export function getFaqEntries(settings: SiteSettings): FaqEntry[] {
  const shipping = settings.shipping;
  const business = settings.business;
  const freeThreshold = formatINR(
    shipping?.freeShippingThreshold ?? settings.freeShippingThreshold ?? 2999,
  );
  const standardFee = formatINR(shipping?.standardFee ?? 199);

  return [
    {
      id: 'faq-ship-1',
      category: 'Shipping',
      question: 'How long does Pan-India delivery take?',
      answer: `Orders are inspected and dispatched within ${shipping?.processingTime || '1–2 business days'}. Tracked express transit typically delivers in ${shipping?.estimatedDelivery || '3–6 business days across India'}.`,
    },
    {
      id: 'faq-ship-2',
      category: 'Shipping',
      question: 'When is shipping complimentary?',
      answer: `All orders totaling ${freeThreshold} or above qualify automatically for complimentary Pan-India express shipping. Orders below that threshold carry a flat ${standardFee} shipping fee.`,
    },
    {
      id: 'faq-fit-1',
      category: 'Sizing & Care',
      question: 'How do AVEZQARIO oversized tees fit?',
      answer:
        'Our tees are cut to an engineered boxy drop-shoulder silhouette. Take your true size for the intended relaxed streetwear drape, or size down one step if you prefer a closer everyday fit.',
    },
    {
      id: 'faq-fit-2',
      category: 'Sizing & Care',
      question: 'How should I wash 280 GSM cotton and 460 GSM hoodies?',
      answer:
        'Machine wash cold (30°C) inside-out on a gentle cycle using mild detergent. Avoid tumble drying and bleach; shade-dry flat or on a wide hanger to preserve collar rib tension and water-based prints.',
    },
    {
      id: 'faq-pay-1',
      category: 'Orders & Payment',
      question: 'Which payment methods are accepted?',
      answer:
        'Storefront online checkout runs in INR (₹) through Razorpay (supporting Indian cards, netbanking, and UPI where enabled on your gateway account). All prices listed are inclusive of applicable GST.',
    },
    {
      id: 'faq-pay-2',
      category: 'Orders & Payment',
      question: 'How can I track my placed order?',
      answer:
        'Sign in under Account & Orders with the Google account used at checkout to view live order statuses, carrier tracking numbers, and invoices.',
    },
    {
      id: 'faq-ret-1',
      category: 'Returns',
      question: 'What is your size exchange and return policy?',
      answer:
        business?.returnPolicyText ||
        'We offer a 7-day size exchange or store credit on unworn, unwashed garments with original swing tags and packaging intact.',
    },
    {
      id: 'faq-ret-2',
      category: 'Returns',
      question: 'How do I initiate an exchange or report a transit defect?',
      answer: `Reach out via our Contact page or email ${business?.businessEmail || 'support@avezqario.com'} within 48 hours of delivery with your order number (AVZ-XXXXXX) and photos so our studio team can arrange pickup.`,
    },
  ];
}
