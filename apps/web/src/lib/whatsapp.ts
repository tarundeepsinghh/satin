import { site } from '@/config/site';

/** wa.me link with a URL-encoded prefilled message. Opens only on user click. */
export const whatsappUrl = (message: string) =>
  `https://wa.me/${site.whatsappNumber}?text=${encodeURIComponent(message)}`;

export const designEnquiryMessage = (designName: string, pageUrl: string) =>
  `Hi, I'm interested in the "${designName}" design I saw on your website: ${pageUrl}. Could you share more details?`;

const ENQUIRY_LABELS: Record<string, string> = {
  name: 'Name', phone: 'Phone', email: 'Email', location: 'Location', contactMethod: 'Preferred contact',
  category: 'Outfit', occasion: 'Occasion', eventDate: 'Event date', timeline: 'Needed by', design: 'Design reference',
  description: 'Details', colour: 'Colours', fabric: 'Fabric', embellishment: 'Embroidery', customisation: 'Customisation',
  quantity: 'Quantity', budget: 'Budget', referenceUrl: 'Inspiration link',
};

/** The custom-made form as a WhatsApp message: one line per filled-in field. */
export function enquiryMessage(data: FormData, reference: string) {
  const lines = Object.entries(ENQUIRY_LABELS)
    .map(([key, label]) => [label, String(data.get(key) ?? '').trim()] as const)
    .filter(([, value]) => value)
    .map(([label, value]) => `*${label}:* ${value}`);
  return `Hi, I'd like to enquire about a custom outfit (ref ${reference}).\n\n${lines.join('\n')}`;
}

export const followUpMessage = (reference: string) =>
  `Hi, I just submitted a custom outfit enquiry through your website. My enquiry reference is ${reference}. I'd like to discuss my design requirements.`;
