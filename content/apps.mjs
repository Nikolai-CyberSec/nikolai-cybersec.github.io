// Facts for each app page. Every number and claim here must match the app's repository
// (docs/STORE_PACKET.md and the course files). Store links stay null until the app is live in that store.

import { readFileSync } from 'node:fs';

const securityLabSamples = JSON.parse(readFileSync(new URL('./security-lab-samples.json', import.meta.url), 'utf8'));

// Converts a course quiz item (prompt, options with ids, answerId) into the page format.
function quizItem(item) {
  return {
    prompt: item.prompt,
    options: item.options.map((option) => option.text),
    answer: item.options.findIndex((option) => option.id === item.answerId),
    explanation: item.explanation,
    source: item.source,
  };
}

// Converts a Core study practice row: prompt, correct answer, three distractors, explanation.
// `place` is where the correct answer is shown, so it is not always first.
function practiceRow([prompt, correct, a, b, c, explanation], place, objective) {
  const options = [a, b, c];
  options.splice(place, 0, correct);
  return { prompt, options, answer: place, explanation, objective };
}

const securityLabFaq = (platform, trademark) => [
  ['Is it free?', 'The app is free to download. The first three modules are free, with one new lesson a day. Full Access is a one-time purchase that opens the other ten modules. There is no subscription.'],
  ['Do I need an account?', 'No. There is no account, no ads and no analytics. Your progress stays on your device.'],
  ['Does it work offline?', 'Yes. Lessons, quizzes, cases and labs work offline. The app connects to the internet only to send feedback you write, to check a purchase with the store and to download the modules you bought.'],
  ['Who is it for?', `Developers, reviewers and security engineers who want to spot ${platform} security problems in code before release. Examples are for defensive review and fixing.`],
  ['Is it affiliated with the platform vendor?', trademark],
];

const coreFaq = (exam, code) => [
  ['Is it free?', 'The app is free to download. The free plan gives one new lesson a day, practice questions and one Help Desk ticket. Premium is a one-time purchase with no subscription.'],
  ['Which exam version does it follow?', `CompTIA A+ ${exam} (${code}), the current objectives at the time of writing. Check the exam version you are booked for on CompTIA's site.`],
  ['Do I need an account?', 'No. There is no account, no ads and no analytics. Your progress stays on your device.'],
  ['Does it work offline?', 'Yes. The app makes no network requests of its own.'],
  ['Is it official CompTIA material?', 'No. It is independent study material, not affiliated with, endorsed by or sponsored by CompTIA. CompTIA and A+ are trademarks of CompTIA, Inc. Practice scores show your progress in the app and do not predict an exam result.'],
];

export const apps = [
  {
    slug: 'security-lab-android',
    name: 'Security Lab for Android',
    family: 'Security Lab',
    // Google Play only: App Review Guideline 2.3.10 bars other mobile platforms' names from an App Store app.
    playOnly: true,
    tagline: 'Practice Android security code reviews with lessons, quizzes and cases.',
    intro: 'Spot Android security flaws before you ship. Review a short Kotlin example, choose what you would flag in a pull request, and see how to fix it.',
    facts: ['13 modules', '312 quiz questions', '13 cases', 'Hands-on labs'],
    topics: ['Android Security Model', 'Android App Internals', 'Android Components and IPC', 'Data Storage and Keystore', 'Network and TLS', 'Authentication and Sessions', 'WebView and Untrusted Input', 'Dependencies and Release Builds', 'Privacy and Resilience', 'Screens and Notifications', 'Updates and Platform Versions', 'Identifiers and User Data', 'Threat Modeling and Resilience'],
    freeTopics: 3,
    howItWorks: 'Each module has a lesson, short quizzes, guided reviews, a hands-on lab you can export, and tasks to inspect and solve. Revisit missed questions and track your progress. Claims in the lessons link to Android Developers, AOSP and OWASP MASVS pages.',
    samples: securityLabSamples['security-lab-android'].map(quizItem),
    faq: securityLabFaq('Android', 'No. Security Lab is an independent course, not affiliated with or endorsed by Google. Android is a trademark of Google LLC.'),
    trademark: 'Security Lab is an independent course, not affiliated with or endorsed by Google. Android is a trademark of Google LLC.',
    stores: { appStore: null, play: null },
    keywords: 'Android security, Kotlin code review, OWASP MASVS, mobile app security, Android Keystore',
  },
  {
    slug: 'security-lab-ios',
    name: 'Security Lab: iOS',
    family: 'Security Lab',
    tagline: 'Practice iOS security code reviews with lessons, quizzes and cases.',
    intro: 'Spot iOS security flaws before you ship. Review a short Swift example, choose what you would flag in a pull request, and see how to fix it.',
    facts: ['13 modules', '312 quiz questions', '13 cases', 'Hands-on labs'],
    topics: ['iOS Security Model', 'iOS App Internals', 'Links and Shared Containers', 'Data Protection and Keychain', 'Network and TLS', 'Authentication and Sessions', 'WKWebView and Untrusted Input', 'Dependencies and Release Builds', 'Privacy and Resilience', 'Screens and Notifications', 'Updates and Platform Versions', 'Privacy and User Data', 'Threat Modeling and Resilience'],
    freeTopics: 3,
    howItWorks: 'Each module has a lesson, short quizzes, guided reviews, a hands-on lab you can export, and tasks to inspect and solve. Revisit missed questions and track your progress. Claims in the lessons link to Apple developer documentation and OWASP MASVS pages.',
    samples: securityLabSamples['security-lab-ios'].map(quizItem),
    faq: securityLabFaq('iOS', 'No. Security Lab is an independent course and has not been authorized, sponsored, or otherwise approved by Apple Inc.'),
    trademark: 'Security Lab is an independent course and has not been authorized, sponsored, or otherwise approved by Apple Inc. Apple, iPhone and Xcode are trademarks of Apple Inc., registered in the U.S. and other countries and regions. IOS is a trademark or registered trademark of Cisco in the U.S. and other countries and is used under license.',
    stores: { appStore: null, play: null },
    keywords: 'iOS security, Swift code review, OWASP MASVS, Keychain, App Transport Security',
  },
  {
    slug: 'security-lab-network',
    name: 'Security Lab: Network',
    family: 'Security Lab',
    tagline: 'Learn network security by reviewing real configurations, with quizzes and labs.',
    intro: 'Spot network security flaws before they reach production. Review a short configuration, choose what you would flag in a change request, and see how to fix it.',
    facts: ['13 modules', '312 quiz questions', '13 cases', 'Hands-on labs'],
    topics: ['Network Security Foundations', 'Packets and Protocol Analysis', 'Firewalls and Filtering', 'Segmentation and Architecture', 'TLS and PKI', 'DNS Security', 'Email and Web Edge Security', 'VPN and Zero Trust', 'Wireless and Network Access', 'Monitoring and Detection', 'DDoS and Routing Resilience', 'Cloud Network Boundary', 'Response and Network Review'],
    freeTopics: 3,
    howItWorks: 'Each module has a lesson, short quizzes, guided reviews, a hands-on lab you can export, and tasks to inspect and solve. Revisit missed questions and track your progress. Claims in the lessons link to their sources, such as RFCs, NIST publications and vendor documentation.',
    samples: securityLabSamples['security-lab-network'].map(quizItem),
    faq: securityLabFaq('network', 'No. Security Lab is an independent course, not affiliated with or endorsed by the organizations and vendors it cites. Product and company names are trademarks of their owners.'),
    trademark: 'Security Lab is an independent course, not affiliated with or endorsed by the organizations and vendors it cites. Product and company names are trademarks of their owners.',
    stores: { appStore: null, play: null },
    keywords: 'network security, firewall configuration review, TLS, DNS security, zero trust, Wireshark',
  },
  {
    slug: 'core-one-study',
    name: 'Core One Study',
    family: 'Core Study',
    tagline: 'Practice for CompTIA A+ Core 1 (220-1201) with lessons, drills, mock exams and a help desk simulator.',
    intro: 'Study for CompTIA A+ Core 1 (220-1201) on your phone, offline and without an account.',
    facts: ['A lesson for each of the 27 objectives', '450 practice questions', '756 flashcards', 'Six 90-question mock exams'],
    topics: ['Mobile Devices', 'Networking', 'Hardware', 'Virtualization and Cloud Computing', 'Hardware and Network Troubleshooting'],
    howItWorks: 'Learn with a lesson for every exam objective, with worked examples, exam traps and comparison tables. Practice with original questions, flashcards, 14 hands-on labs, 15 step-ordering tasks and a help desk simulator where you diagnose a fault from evidence. Set an exam date for a short daily session, review questions at the right time, and see how ready you are in each domain.',
    free: 'Free to start: one new lesson a day, practice questions and one Help Desk ticket. Premium is a one-time purchase, with no subscription, and opens every lesson, the six mock exams, the labs and custom practice.',
    samples: [
      practiceRow(['A field technician needs to read a contactless tag by briefly tapping a phone against it. Which phone interface is appropriate?', 'NFC', 'Bluetooth audio', 'Wi-Fi Direct', 'Cellular data', 'NFC is designed for close-range interactions such as reading compatible passive tags. The other interfaces serve longer-range or network connections.'], 2, '1.2'),
      practiceRow(['A mobile carrier says a new phone can activate without a removable card. What should the user provision?', 'An eSIM profile from the carrier', 'An MDM certificate from the Wi-Fi network', 'A Bluetooth pairing profile', 'A DHCP reservation from the router', 'An eSIM can hold a remotely provisioned carrier profile on a supported device. The other settings do not provision cellular service.'], 1, '1.3'),
    ],
    faq: coreFaq('Core 1', '220-1201'),
    trademark: 'Core One Study is independent study material. It is not affiliated with, endorsed by or sponsored by CompTIA. CompTIA and A+ are trademarks of CompTIA, Inc.',
    stores: { appStore: null, play: null },
    keywords: 'CompTIA A+, Core 1, 220-1201, A+ practice test, A+ study guide, IT certification',
  },
  {
    slug: 'core-two-study',
    name: 'Core Two Study',
    family: 'Core Study',
    tagline: 'Practice for CompTIA A+ Core 2 (220-1202) with lessons, drills and mock exams.',
    intro: 'Study for CompTIA A+ Core 2 (220-1202) on your phone, offline and without an account.',
    facts: ['A lesson for every objective', '455 practice questions', '901 flashcards', 'Six 90-question mock exams'],
    topics: ['Operating Systems', 'Security', 'Software Troubleshooting', 'Operational Procedures'],
    howItWorks: 'Learn with a lesson for every exam objective, with worked examples and exam traps. Practice with original questions that explain every choice, flashcards, hands-on exercises and step-ordering tasks such as the malware removal procedure. Work help desk tickets from the first check to the resolution note. Set an exam date for a short daily session and see how ready you are in each domain.',
    free: 'Free to start: one new lesson a day, practice questions and one Help Desk ticket. Premium is a one-time purchase, with no subscription, and opens every lesson, the six mock exams and the rest of the tools.',
    samples: [
      practiceRow(['An employee leaves today. What should the off-boarding checklist do first?', 'Disable the user’s accounts', 'Order a replacement laptop for the next hire', 'Archive the user’s ticket history', 'Update the knowledge base with their notes', 'Removing access comes first, then equipment and data handover.'], 2, '4.1'),
      practiceRow(['Which record shows that a server hosts the CRM application and which switch it connects to?', 'The CMDB', 'The incident report for last week’s outage', 'The external SLA with the vendor', 'The new user onboarding checklist', 'A configuration management database records configuration items and how they relate.'], 1, '4.1'),
    ],
    faq: coreFaq('Core 2', '220-1202'),
    trademark: 'Core Two Study is independent study material. It is not affiliated with, endorsed by or sponsored by CompTIA. CompTIA and A+ are trademarks of CompTIA, Inc.',
    stores: { appStore: null, play: null },
    keywords: 'CompTIA A+, Core 2, 220-1202, A+ practice test, A+ study guide, IT certification',
  },
];
