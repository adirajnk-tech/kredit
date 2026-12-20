import { Linking } from 'react-native';

const open = (url: string) => Linking.openURL(url).catch(() => undefined);

/** Call or WhatsApp a number that was shared after both people agreed. */
export const callNumber = (phone: string) => open(`tel:${phone}`);
export const whatsappNumber = (phone: string, text: string) =>
  open(`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`);
/** Share text through WhatsApp's own picker (no number needed, nothing sent by KREDIT). */
export const shareOnWhatsapp = (text: string) =>
  open(`https://wa.me/?text=${encodeURIComponent(text)}`);
export const openUpi = (link: string) => open(link);
