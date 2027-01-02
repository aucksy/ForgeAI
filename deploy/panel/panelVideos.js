// F685 (R-1212): the Hindi help videos about the pages of the gym panel. ONE ENTRY = ONE VIDEO, with every word people read
// about it, so a new video is one link here and one small panel deploy, never a change of the panel's own code.
//   key        the name of the film (Marketing's list of films uses the same one)
//   pages      where its button stands: an exact address of the panel, or /members/:id for the page of one member. The first
//              one is its home in the list of all videos on "Help and feedback"
//   owner      true: work that only the owner may do, so the front desk does not see it
//   hindi      the title, as on YouTube
//   line       what it shows, in English;  hinglish: the same line in Hinglish
//   secs       its length
//   url        '' = not on YouTube yet: the entry is not in the answer, and nobody sees an empty place
// The videos are unlisted, and this file is public: a video must show made-up people only.
// Read by GET /api/panel-videos (the panel: apps/dashboard/src/crm/logic/pageVideos.ts). The member videos: helpVideos.js.

import { videoLinkOk } from './helpVideos.js';

export const PANEL_VIDEOS = [
  { key: 'today', pages: ['/'], owner: false, hindi: 'सुबह जिम खोलकर सबसे पहले क्या देखें? Today पेज', line: 'What to look at first in the morning', hinglish: 'Subah sabse pehle kya dekhein', secs: 113, url: 'https://youtu.be/8hF5iB0Emqg' },
  { key: 'bell', pages: ['/'], owner: false, hindi: 'घंटी में क्या आता है? मेंबर का सवाल कभी ना छूटे', line: 'See what the bell shows, so you never miss a member’s question', hinglish: 'Dekho bell mein kya aata hai, taaki member ka sawaal na chhoote', secs: 70, url: '' },
  { key: 'addmember', pages: ['/members'], owner: false, hindi: 'नया मेंबर कैसे जोड़ें? डिस्काउंट, आधे पैसे, हर केस', line: 'Add a member, give a discount, or take only some of the money now', hinglish: 'Naya member jodo, discount do, ya abhi thode paise lo', secs: 153, url: 'https://youtu.be/BDRKxAkRFpY' },
  { key: 'dues', pages: ['/members', '/members/:id', '/money'], owner: false, hindi: 'बाकी पैसे कैसे लें, और प्लान कैसे रिन्यू करें?', line: 'Collect dues and renew a plan', hinglish: 'Baaki fees lo aur plan renew karo', secs: 123, url: 'https://youtu.be/sA6SpI0GvkU' },
  { key: 'fixmember', pages: ['/members/:id', '/members'], owner: true, hindi: 'प्लान रोकना, ग़लत रसीद, ग़लत प्लान ठीक करना', line: 'Freeze a plan, or cancel a wrong receipt or plan', hinglish: 'Plan freeze karo, ya galat receipt ya plan cancel karo', secs: 122, url: 'https://youtu.be/k-15tAKtD6k' },
  { key: 'import', pages: ['/members/import', '/members'], owner: false, hindi: 'Excel से सारे मेंबर एक साथ कैसे लाएँ?', line: 'Add all your members from one Excel file', hinglish: 'Ek Excel file se saare members jodo', secs: 78, url: '' },
  { key: 'pass', pages: ['/members'], owner: false, hindi: 'पास कंपनी से आने वाले मेंबर का हिसाब', line: 'Add members who come through a pass company, and count their visits', hinglish: 'Pass company se aane wale members jodo, aur unki visits gino', secs: 77, url: '' },
  { key: 'visits', pages: ['/attendance'], owner: false, hindi: 'मेंबर का चेक-इन: नाम से और QR से', line: 'Check members in by name or by QR', hinglish: 'Members ka check-in, naam se ya QR se', secs: 110, url: 'https://youtu.be/hH1htoCHmDA' },
  { key: 'money', pages: ['/money'], owner: true, hindi: 'जिम में कितने पैसे आए? गल्ला मिलाना, रसीद, बाकी', line: 'See the money that came in, match your cash, and check dues', hinglish: 'Dekho kitne paise aaye, galla milao, aur baaki fees dekho', secs: 99, url: 'https://youtu.be/uS9Q91lAQtc' },
  { key: 'upiqr', pages: ['/money', '/members/:id', '/settings/payments'], owner: false, hindi: 'UPI QR दिखाकर फ़ीस कैसे लें?', line: 'Show a UPI QR code to take a fee', hinglish: 'UPI QR dikhao aur fees lo', secs: 61, url: '' },
  { key: 'enquiries', pages: ['/enquiries'], owner: false, hindi: 'पूछने वाले को मेंबर कैसे बनाएँ?', line: 'Turn an enquiry into a member', hinglish: 'Enquiry wale ko member banao', secs: 104, url: 'https://youtu.be/wjkQEv8cwq8' },
  { key: 'friend', pages: ['/enquiries'], owner: false, hindi: 'मेंबर दोस्त को लाए, तो उसे फ़्री दिन कैसे दें?', line: 'When a member brings a friend, add the friend and give the member free days', hinglish: 'Member dost ko laaye to dost ko jodo, aur member ko free days do', secs: 76, url: '' },
  { key: 'membermsg', pages: ['/member-messages', '/questions'], owner: false, hindi: 'मेंबर के मैसेज, शिकायत और सवाल का जवाब देना', line: 'Answer messages, complaints and questions from members', hinglish: 'Members ke messages, complaints aur sawaalon ka jawab do', secs: 85, url: 'https://youtu.be/sG4zGOv9XSQ' },
  { key: 'invite', pages: ['/settings/invite', '/members/app'], owner: false, hindi: 'मेंबर के फ़ोन में जिम का ऐप कैसे लाएँ? QR पोस्टर और लिंक', line: 'Put the gym app on members’ phones with a QR poster or a link', hinglish: 'QR poster ya link se members ke phone mein gym ka app daalo', secs: 71, url: '' },
  { key: 'joinonline', pages: ['/settings/invite', '/', '/setup'], owner: false, hindi: 'घर बैठे जिम जॉइन: रिक्वेस्ट आए, तो क्या करें?', line: 'Answer people who ask to join online', hinglish: 'Online join karne walon ki request par kya karein', secs: 80, url: '' },
  { key: 'plans', pages: ['/plans'], owner: true, hindi: 'नया प्लान बनाना, और दाम बदलना', line: 'Make a new plan, or change a price', hinglish: 'Naya plan banao, ya daam badlo', secs: 79, url: 'https://youtu.be/IAd187mw37o' },
  { key: 'shop', pages: ['/shop'], owner: false, hindi: 'जिम में प्रोटीन और सामान बेचना: Shop', line: 'Sell protein and other items, and give members their orders', hinglish: 'Protein aur saaman becho, aur members ko unka order do', secs: 82, url: 'https://youtu.be/PCRFHrNBYUM' },
  { key: 'expenses', pages: ['/expenses'], owner: true, hindi: 'जिम ने इस महीने कितना कमाया? ख़र्चा और मुनाफ़ा', line: 'Write down expenses and see the profit', hinglish: 'Kharcha likho aur munaafa dekho', secs: 69, url: 'https://youtu.be/n4NSESDUs9k' },
  { key: 'growth', pages: ['/growth'], owner: true, hindi: 'आपका जिम बढ़ रहा है या नहीं? Your growth पेज', line: 'See if your gym is growing', hinglish: 'Dekho ki gym badh raha hai ya nahi', secs: 77, url: '' },
  { key: 'trainers', pages: ['/trainers'], owner: false, hindi: 'ट्रेनर का समय, और पर्सनल ट्रेनिंग की बुकिंग', line: 'Set a trainer’s hours and book personal training', hinglish: 'Trainer ka time likho aur personal training book karo', secs: 79, url: 'https://youtu.be/fJ73EZz8oEc' },
  { key: 'pt', pages: ['/trainers', '/plans', '/members/:id'], owner: false, hindi: 'पर्सनल ट्रेनिंग बेचना, और सेशन गिनना', line: 'Sell personal training and count the sessions', hinglish: 'Personal training becho aur sessions gino', secs: 70, url: 'https://youtu.be/NV8cfoselfg' },
  { key: 'workoutplans', pages: ['/workouts'], owner: false, hindi: 'मेंबर को वर्कआउट प्लान कैसे भेजें?', line: 'Send a workout plan to one member or to all', hinglish: 'Ek member ko ya sabko workout plan bhejo', secs: 97, url: 'https://youtu.be/JQdjn9erBtc' },
  { key: 'dietplans', pages: ['/diet'], owner: false, hindi: 'मेंबर को डाइट प्लान कैसे भेजें?', line: 'Send a diet plan to a member', hinglish: 'Member ko diet plan bhejo', secs: 80, url: 'https://youtu.be/7UIdI_Mqp94' },
  { key: 'progress', pages: ['/trainer'], owner: false, hindi: 'कौन सा मेंबर आगे बढ़ रहा है? Training progress', line: 'See which members get stronger and who needs help', hinglish: 'Dekho kaun aage badh raha hai aur kise madad chahiye', secs: 88, url: '' },
  { key: 'messages', pages: ['/messages'], owner: true, hindi: 'सारे मेंबर्स को एक साथ मैसेज कैसे भेजें?', line: 'Send one message to all members', hinglish: 'Saare members ko ek saath message bhejo', secs: 94, url: 'https://youtu.be/8NMfVH5UyQo' },
  { key: 'reminders', pages: ['/messages/reminders', '/messages'], owner: true, hindi: 'प्लान ख़त्म, पैसे बाकी, जन्मदिन: अपने आप रिमाइंडर', line: 'Automatic reminders for ending plans, dues and birthdays', hinglish: 'Plan khatam hone, baaki fees aur birthday ke automatic reminders', secs: 80, url: 'https://youtu.be/wqO3akWsLtc' },
  { key: 'workoutoffer', pages: ['/messages/offer', '/messages'], owner: true, hindi: 'ज़्यादा दिन आओ, मुफ़्त दिन पाओ: Workout offer', line: 'Give free days to members who train often', hinglish: 'Zyada aane wale members ko free days do', secs: 94, url: 'https://youtu.be/g4ViyL5wu5U' },
  { key: 'setup', pages: ['/setup'], owner: true, hindi: 'नया जिम चालू करना: 8 आसान काम', line: 'Set up a new gym in 8 steps', hinglish: 'Naya gym 8 steps mein set up karo', secs: 80, url: 'https://youtu.be/sSScBmeYNDI' },
  { key: 'timings', pages: ['/settings/timings'], owner: true, hindi: 'जिम का समय और त्योहार की छुट्टी कैसे लिखें?', line: 'Enter your gym’s hours and holidays', hinglish: 'Gym ka time aur chhutti likho', secs: 73, url: 'https://youtu.be/46S3DEQejyM' },
  { key: 'branding', pages: ['/settings/branding'], owner: true, hindi: 'ऐप में अपने जिम का लोगो और रंग कैसे लगाएँ?', line: 'Put your logo and colours in the member app', hinglish: 'Member app mein apna logo aur rang lagao', secs: 64, url: '' },
  { key: 'staff', pages: ['/settings/people'], owner: true, hindi: 'स्टाफ़ को अपना साइन-इन कैसे दें? कोड, पिन, फ़ोन खोया', line: 'Give each staff person their own sign-in', hinglish: 'Har staff ko unka apna sign-in do', secs: 79, url: '' },
  { key: 'settings', pages: ['/settings'], owner: true, hindi: 'Settings में क्या-क्या है? नाम, UPI ID, अलर्ट, बैकअप', line: 'Change your gym’s name, UPI ID and alerts, and save a backup', hinglish: 'Gym ka naam, UPI ID aur alerts badlo, aur backup lo', secs: 75, url: '' },
  { key: 'look', pages: ['/settings'], owner: false, hindi: 'पैनल की भाषा, बटन और अलर्ट अपने हिसाब से', line: 'Choose the language, the colours, the quick buttons and the alerts', hinglish: 'Language, colour, quick buttons aur alerts chuno', secs: 80, url: '' },
  { key: 'paymettleup', pages: ['/settings/mettleup'], owner: true, hindi: 'MettleUp की फ़ीस कैसे भरें? तीन आसान काम', line: 'Pay your MettleUp fee', hinglish: 'MettleUp ki fees bharo', secs: 65, url: '' },
  { key: 'assistant', pages: ['/assistant'], owner: true, hindi: 'AI Assistant से पूछिए, और काम कराइए', line: 'Ask the AI Assistant a question, or give it a job', hinglish: 'AI Assistant se sawaal poochho, ya usse kaam karao', secs: 68, url: '' },
  { key: 'help', pages: ['/feedback'], owner: false, hindi: 'पैनल में अटक गए? मदद कैसे माँगें?', line: 'Ask for help when you are stuck', hinglish: 'Kahin atak jao to madad maango', secs: 59, url: '' },
];

/** The videos that are on YouTube. An entry with no link, or a link that is not one YouTube video, is left out. PURE. */
export function panelVideosNow(list = PANEL_VIDEOS) {
  return list
    .filter((v) => videoLinkOk(v?.url))
    .map(({ key, pages, owner, hindi, line, hinglish, secs, url }) => ({ key, pages, owner, hindi, line, hinglish, secs, url }));
}

/** GET /api/panel-videos: {videos}. No sign-in, and nothing about the caller is kept. Only our own panel reads it (no CORS). */
export function panelVideosAnswer(request, list = PANEL_VIDEOS) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  return new Response(JSON.stringify({ videos: panelVideosNow(list) }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store', // a new video shows at the next ask
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
