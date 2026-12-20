import type { Language } from '@/api';

/**
 * The short privacy notice shown before sign-up (DPDP Act 2023, s.5 and DPDP Rules 2025, r.3):
 * what we collect, why, and how to withdraw consent or complain. Plain words, one screen,
 * offered in English, Hindi, Konkani and Marathi. The full policy lives on the website.
 */
export const NOTICE_VERSION = '2026-12';

export interface Notice {
  title: string;
  points: string[];
  rights: string;
}

export const PRIVACY_NOTICE: Record<Language, Notice> = {
  en: {
    title: 'How KREDIT uses your data',
    points: [
      'Your phone number, name and area: to create your account and let people contact you for a job.',
      'Your location, only while you use the app: to find work nearby and to check that jobs really happened.',
      'Job, payment and rating records: to build your Karma and Work Passport.',
      'Contacts, only if you allow it: turned into one-way codes to show "hired by someone you know". We never message your contacts.',
      'We never ask for Aadhaar, never sell your data, and never share it with lenders without asking you first.',
    ],
    rights:
      'You can see, download, correct or delete your data, and withdraw any consent, from Me → Privacy and data. Complaints: Me → Help and requests. We reply within 30 days. You may also approach the Data Protection Board of India.',
  },
  hi: {
    title: 'KREDIT आपके डेटा का उपयोग कैसे करता है',
    points: [
      'आपका फ़ोन नंबर, नाम और इलाका: खाता बनाने और काम के लिए लोग आपसे संपर्क कर सकें।',
      'आपकी लोकेशन, सिर्फ़ ऐप चलाते समय: पास का काम ढूँढने और यह जाँचने के लिए कि काम सच में हुआ।',
      'काम, भुगतान और रेटिंग का रिकॉर्ड: आपका Karma और Work Passport बनाने के लिए।',
      'कॉन्टैक्ट्स, सिर्फ़ आपकी अनुमति से: एकतरफ़ा कोड में बदले जाते हैं। हम आपके कॉन्टैक्ट्स को कभी मैसेज नहीं करते।',
      'हम आधार कभी नहीं माँगते, आपका डेटा कभी नहीं बेचते, और आपसे पूछे बिना किसी लोन देने वाले को नहीं देते।',
    ],
    rights:
      'Me → Privacy and data में आप अपना डेटा देख, डाउनलोड, सुधार या मिटा सकते हैं और कोई भी सहमति वापस ले सकते हैं। शिकायत: Me → Help and requests. हम 30 दिन में जवाब देते हैं। आप भारत के डेटा संरक्षण बोर्ड से भी संपर्क कर सकते हैं।',
  },
  kok: {
    title: 'KREDIT तुमचो डेटा कसो वापरता',
    points: [
      'तुमचो फोन नंबर, नांव आनी वाठार: खातें करपाक आनी कामा खातीर लोकांक तुमकां संपर्क करपाक।',
      'तुमची जागा, फकत ॲप वापरतना: लागसारचें काम सोदपाक आनी काम खरेंच जालें काय ना तें पळोवपाक।',
      'काम, पयशे आनी रेटिंगाचो रेकॉर्ड: तुमचो Karma आनी Work Passport तयार करपाक।',
      'कॉन्टॅक्ट्स, फकत तुमच्या परवानगेन: एकवाटेच्या कोडांनी बदलतात। आमी तुमच्या कॉन्टॅक्टांक केन्नाच मेसेज धाडिनांव।',
      'आमी केन्नाच आधार मागना, तुमचो डेटा विकना, आनी तुमकां विचारिनासतना कर्ज दिवपी कडेन दिवना।',
    ],
    rights:
      'Me → Privacy and data हांगा तुमी तुमचो डेटा पळोवंक, डाउनलोड करूंक, सुदारूंक वा काडून उडोवंक शकतात आनी खंयचीय मान्यताय परत घेवंक शकतात। कागाळ: Me → Help and requests. आमी 30 दिसां भितर जाप दितात।',
  },
  mr: {
    title: 'KREDIT तुमचा डेटा कसा वापरतो',
    points: [
      'तुमचा फोन नंबर, नाव आणि परिसर: खाते तयार करण्यासाठी आणि कामासाठी लोकांनी तुम्हाला संपर्क करावा म्हणून.',
      'तुमचे लोकेशन, फक्त ॲप वापरताना: जवळचे काम शोधण्यासाठी आणि काम खरंच झाले हे तपासण्यासाठी.',
      'काम, पेमेंट आणि रेटिंगचा रेकॉर्ड: तुमचा Karma आणि Work Passport बनवण्यासाठी.',
      'कॉन्टॅक्ट्स, फक्त तुमच्या परवानगीने: एकमार्गी कोडमध्ये बदलले जातात. आम्ही तुमच्या कॉन्टॅक्ट्सना कधीही मेसेज करत नाही.',
      'आम्ही आधार कधीही मागत नाही, तुमचा डेटा विकत नाही, आणि तुम्हाला न विचारता कर्ज देणाऱ्यांना देत नाही.',
    ],
    rights:
      'Me → Privacy and data मध्ये तुम्ही तुमचा डेटा पाहू, डाउनलोड करू, दुरुस्त करू किंवा हटवू शकता आणि कोणतीही संमती मागे घेऊ शकता. तक्रार: Me → Help and requests. आम्ही 30 दिवसांत उत्तर देतो.',
  },
};
