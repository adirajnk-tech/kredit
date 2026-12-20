/**
 * Pilot categories, chosen for North Goa (villas, homestays, homes) and Pune societies.
 * Names: English, Hindi, Konkani (Devanagari), Marathi. Ride services are intentionally absent.
 */
export const CATEGORY_SEED: {
  slug: string;
  icon: string;
  names: { en: string; hi: string; kok: string; mr: string };
  minKarmaAmountPaise?: number;
}[] = [
  {
    slug: 'house-cleaning',
    icon: 'broom',
    names: { en: 'House cleaning', hi: 'घर की सफ़ाई', kok: 'घर निवळ करप', mr: 'घराची साफसफाई' },
  },
  {
    slug: 'villa-housekeeping',
    icon: 'home',
    names: {
      en: 'Villa housekeeping',
      hi: 'विला हाउसकीपिंग',
      kok: 'व्हिला हाउसकीपिंग',
      mr: 'व्हिला हाउसकीपिंग',
    },
  },
  {
    slug: 'deep-cleaning',
    icon: 'sparkles',
    names: { en: 'Deep cleaning', hi: 'डीप क्लीनिंग', kok: 'खोल निवळसाण', mr: 'डीप क्लीनिंग' },
  },
  {
    slug: 'cook',
    icon: 'chef-hat',
    names: { en: 'Cook', hi: 'रसोइया', kok: 'रांदपी', mr: 'स्वयंपाकी' },
  },
  {
    slug: 'laundry-ironing',
    icon: 'shirt',
    names: {
      en: 'Laundry and ironing',
      hi: 'कपड़े धुलाई और इस्त्री',
      kok: 'कपडे धुवप आनी इस्त्री',
      mr: 'कपडे धुणे व इस्त्री',
    },
  },
  {
    slug: 'gardening',
    icon: 'leaf',
    names: { en: 'Gardening', hi: 'बागवानी', kok: 'बागायत', mr: 'बागकाम' },
  },
  {
    slug: 'pool-cleaning',
    icon: 'waves',
    names: { en: 'Pool cleaning', hi: 'पूल सफ़ाई', kok: 'पूल निवळ करप', mr: 'पूल साफसफाई' },
  },
  {
    slug: 'plumber',
    icon: 'wrench',
    names: { en: 'Plumber', hi: 'प्लंबर', kok: 'प्लंबर', mr: 'प्लंबर' },
  },
  {
    slug: 'electrician',
    icon: 'zap',
    names: { en: 'Electrician', hi: 'इलेक्ट्रीशियन', kok: 'इलेक्ट्रिशियन', mr: 'इलेक्ट्रिशियन' },
  },
  {
    slug: 'ac-repair',
    icon: 'snowflake',
    names: {
      en: 'AC service and repair',
      hi: 'एसी सर्विस और रिपेयर',
      kok: 'एसी सर्विस',
      mr: 'एसी सर्व्हिस व दुरुस्ती',
    },
  },
  {
    slug: 'appliance-repair',
    icon: 'tool',
    names: { en: 'Appliance repair', hi: 'उपकरण मरम्मत', kok: 'उपकरण दुरुस्ती', mr: 'उपकरण दुरुस्ती' },
  },
  {
    slug: 'carpenter',
    icon: 'hammer',
    names: { en: 'Carpenter', hi: 'बढ़ई', kok: 'चारी', mr: 'सुतार' },
  },
  {
    slug: 'painter',
    icon: 'paint-roller',
    names: { en: 'Painter', hi: 'पेंटर', kok: 'रंगारी', mr: 'रंगारी' },
  },
  {
    slug: 'mason-tiling',
    icon: 'bricks',
    names: {
      en: 'Mason and tiling',
      hi: 'राजमिस्त्री और टाइल',
      kok: 'गवंडी आनी टायल',
      mr: 'गवंडी व टाइल',
    },
  },
  {
    slug: 'pest-control',
    icon: 'bug',
    names: { en: 'Pest control', hi: 'कीट नियंत्रण', kok: 'किडयांचें नियंत्रण', mr: 'कीटक नियंत्रण' },
  },
  {
    slug: 'water-tank-cleaning',
    icon: 'droplet',
    names: {
      en: 'Water tank cleaning',
      hi: 'पानी टंकी सफ़ाई',
      kok: 'उदका टांकी निवळ करप',
      mr: 'पाण्याची टाकी साफसफाई',
    },
  },
  {
    slug: 'coconut-plucking',
    icon: 'palm-tree',
    names: { en: 'Coconut plucking', hi: 'नारियल तोड़ना', kok: 'नाल काडप', mr: 'नारळ काढणे' },
  },
  {
    slug: 'helper-labour',
    icon: 'hard-hat',
    names: {
      en: 'Helper and labour',
      hi: 'हेल्पर और मज़दूर',
      kok: 'मदतनीस आनी कामगार',
      mr: 'मदतनीस व मजूर',
    },
  },
  {
    slug: 'moving-help',
    icon: 'package',
    names: {
      en: 'Moving and shifting help',
      hi: 'सामान शिफ़्टिंग',
      kok: 'सामान हालोवप',
      mr: 'सामान हलवणे',
    },
  },
  {
    slug: 'elder-care',
    icon: 'heart-handshake',
    names: { en: 'Elder care', hi: 'बुज़ुर्ग देखभाल', kok: 'जाण्ट्यांची काळजी', mr: 'ज्येष्ठ काळजी' },
  },
  {
    slug: 'babysitting',
    icon: 'baby',
    names: { en: 'Babysitting', hi: 'बच्चों की देखभाल', kok: 'भुरग्यांची काळजी', mr: 'मुलांची काळजी' },
  },
  {
    slug: 'tutoring',
    icon: 'book-open',
    names: { en: 'Home tutoring', hi: 'होम ट्यूशन', kok: 'घरा शिकवणी', mr: 'घरगुती शिकवणी' },
  },
  {
    slug: 'beautician',
    icon: 'scissors',
    names: {
      en: 'Beautician at home',
      hi: 'घर पर ब्यूटीशियन',
      kok: 'घरा ब्युटिशियन',
      mr: 'घरी ब्युटिशियन',
    },
  },
  {
    slug: 'event-staff',
    icon: 'party-popper',
    names: {
      en: 'Event and party staff',
      hi: 'इवेंट स्टाफ़',
      kok: 'कार्यक्रम कामगार',
      mr: 'कार्यक्रम कर्मचारी',
    },
  },
  {
    slug: 'bike-scooter-repair',
    icon: 'bike',
    names: {
      en: 'Bike and scooter repair',
      hi: 'बाइक और स्कूटर रिपेयर',
      kok: 'बायक आनी स्कूटर दुरुस्ती',
      mr: 'बाइक व स्कूटर दुरुस्ती',
    },
  },
];
