/**
 * Hinglish for the owner's first-day screens (owner, 1 Nov 2026): Hindi words in English letters,
 * the way gym owners type on WhatsApp. The KEY is the English line exactly as the screen has it; the
 * value is the Hinglish. A line with no entry stays English (lang.ts).
 *
 * Rules (test/crm/hinglish.test.ts checks them): every key is an English line that is really in the
 * app; every `{value}` in the key is in the Hinglish too; no Devanagari letters. Keep MettleUp,
 * numbers and ₹ as they are. Words owners already say in English (member, plan, gym, PIN, WhatsApp,
 * QR, link, code) stay English. Whole, simple sentences.
 *
 * Scope for now: sign-in and start page, Create my gym, Get started, Today, the main menu, Members and
 * Add member, Plans, Invite. More screens can follow by wrapping their words in t() and adding lines.
 */

export const HINGLISH: Readonly<Record<string, string>> = {
  // ── Main menu ──────────────────────────────────────────────────────────
  Today: 'Aaj',
  Members: 'Members',
  Shop: 'Shop',
  'Messages & offers': 'Messages aur offers',
  'Workout offer': 'Workout offer',
  Visits: 'Hazri',
  Money: 'Hisaab',
  'Your growth': 'Aapki growth',
  Plans: 'Plans',
  Enquiries: 'Enquiry',
  Expenses: 'Kharche',
  'Workout plans': 'Workout plans',
  'Diet plans': 'Diet plans',
  // F109 (#46): words: owner approves before live.
  'Training progress': 'Training progress',
  Trainers: 'Trainers',
  // R-319 item 1 (4 Nov 2026): words: owner checks at UAT.
  // Fresh eyes (14 Nov 2026): the page was "Questions" (one word, also a type inside Member messages).
  // R-533 (14 Nov 2026): then "Questions for trainers"; the owner answers them too, so "Member questions".
  'Member questions': 'Members ke sawaal',
  // Owner, 12 Nov 2026 (0069): words: owner checks at UAT.
  'Member messages': 'Members ke messages',
  Challenges: 'Challenges',
  Branding: 'Logo aur rang',
  'Gym timings': 'Gym ka time',
  // F207: the gym's own free web page (menu row).
  'Your web page': 'Aapka web page',
  'Your gym’s free page: fees, timings and photos': 'Aapke gym ka free page: fees, timings aur photos',
  'The gym’s free web page': 'Gym ka free web page',
  // R-526 (14 Nov 2026): the menu's group headings and Set up your gym. Words: owner checks at UAT.
  'Set up your gym': 'Apna gym set up karo',
  Training: 'Training',
  'Reach members': 'Members tak pahuncho',
  'Your gym': 'Aapka gym',
  Settings: 'Settings',
  'Help and feedback': 'Help aur feedback',
  'All branches': 'Saari branches',
  More: 'Aur',
  'Staff & sign-in': 'Staff aur sign-in',
  'Invite members': 'Members ko bulao',
  "What's new": 'Naya kya hai',
  'Is the gym growing since MettleUp? Month by month': 'MettleUp ke baad gym badh raha hai? Mahine dar mahine',
  'Prices and durations': 'Daam aur kitne din',
  'People who asked about joining': 'Jinhone joining ke baare mein poocha',
  'Money going out, and profit': 'Jaane wala paisa, aur munafa',
  'Send members their routines': 'Members ko unka workout bhejo',
  'Send members what to eat': 'Members ko khaane ka plan bhejo',
  'Orders from the app': 'App se aaye orders',
  'Messages, offers and wishes to members': 'Members ko messages, offers aur wishes',
  'Your logo and colours in the member app': 'Member app mein aapka logo aur rang',
  'When you are open, for members to see': 'Gym kab khula hai, members ke liye',
  'When the gym is open': 'Gym kab khula hai',
  'A monthly goal for members, and the leaderboard': 'Members ke liye mahine ka goal, aur leaderboard',
  'Who has reached the goal': 'Kisne goal poora kiya',
  'Who can open this admin app, and your PIN': 'Yeh admin app kaun khol sakta hai, aur aapka PIN',
  'Your PIN, and signing out': 'Aapka PIN, aur sign out',
  'Link and QR poster': 'Link aur QR poster',
  'Gym details, payments and the member app': 'Gym ki details, payments aur member app',
  'Screen colours, app, sign-in': 'Screen ke rang, app, sign-in',
  'Changes to this admin app': 'Is admin app mein kya badla',
  'Ask a question, or tell MettleUp a problem or an idea': 'Sawaal poocho, ya MettleUp ko koi dikkat ya idea batao',

  // ── Start page, sign in, Create my gym ─────────────────────────────────
  'for Gyms': 'Gyms ke liye',
  // R-259: the side menu's quiet line before the steel MettleUp name.
  'Powered by': 'Powered by',
  'Run your gym: members, renewals, dues and attendance. Plus a shop your members order from in the MettleUp app.':
    'Apna gym chalao: members, renewal, baaki fees aur hazri. Saath mein ek shop, jahan se members MettleUp app mein order karte hain.',
  'Sign in': 'Sign in karo',
  'Set up a new gym': 'Naya gym banao',
  // R-447: the quiet line under the sign-in form (and under the set-up form).
  'New to MettleUp?': 'MettleUp pe naye hain?',
  // R-447: under the computer's side menu when it is longer than the window.
  'More below': 'Neeche aur hai',
  'Already use MettleUp?': 'Pehle se MettleUp use karte hain?',
  'Sign in with your mobile number and your 6-digit PIN.': 'Apne mobile number aur 6-digit PIN se sign in karo.',
  // R-446: inside the iPhone home-screen app (iPhone keeps its storage apart from Safari).
  'Welcome to the admin app. Please sign in once more here. iPhone keeps this app apart from Safari. After this, you stay signed in.':
    'Admin app mein aapka swagat hai. Yahan ek baar phir sign in karo. iPhone is app ko Safari se alag rakhta hai. Iske baad aap sign in hi rahenge.',
  'Owner and forgot your PIN? Open MettleUp in Safari, where you are still signed in. Go to More → Staff & sign-in, tap “Make sign-in code” and type that code here.':
    'Owner hain aur PIN bhool gaye? Safari mein MettleUp kholo, wahan aap abhi bhi sign in hain. More → Staff & sign-in par jao, “Make sign-in code” dabao aur woh code yahan likho.',
  'Start your gym': 'Apna gym shuru karo',
  'New here? Set up your gym': 'Naye hain? Apna gym banao',
  'Free for 3 months. No card. Your members’ app is free, always.':
    '3 mahine free. Card nahi chahiye. Aapke members ki app hamesha free hai.',
  'Starts empty. You add your own members and prices.': 'Gym khaali shuru hota hai. Aap apne members aur daam khud daalte hain.',
  'See it working': 'Chalta hua dekho',
  // R-449 (R-447 fresh eyes): "You get a real gym code" puzzled someone only trying the demo.
  'Opens a sample gym with made-up members, payments and a shop. To try the member side too, open “Invite members” in the demo and scan its QR with the MettleUp app on a phone. Order something there, and the order shows up in the demo’s Shop.':
    'Ek sample gym khulta hai, jismein dummy members, payments aur shop hain. Member wala hissa bhi dekhna hai? Demo mein “Members ko bulao” kholo aur uska QR phone par MettleUp app se scan karo. Wahan kuch order karo, order demo ki Shop mein dikhega.',
  'Start demo': 'Demo shuru karo',
  // R-449: the line at the top of the sign-in page after signing out (R-448 fresh eyes: it stayed English).
  'You are signed out of this device.': 'Aap is device se sign out ho gaye hain.',
  'You were signed out of this gym. Sign in again with your PIN. If it does not work, tap “Forgot your PIN?”, or ask a gym owner for a sign-in code.':
    'Aap is gym se sign out ho gaye hain. Apne PIN se phir sign in karo. Agar nahi chale, to “PIN bhool gaye?” dabao, ya gym ke owner se sign-in code lo.',
  'You no longer have access to this gym. Talk to the gym owner.': 'Ab aap is gym ko nahi khol sakte. Gym owner se baat karo.',
  // R-1363: what a signed-out device still holds.
  '1 payment taken on this device is not in the gym’s records yet. Ask the gym owner to sign in here once, with internet, and to sign out again after it is sent.':
    'Is device par li gayi 1 payment abhi gym ke record mein nahi hai. Gym owner se kaho ki internet ke saath yahan ek baar sign in kare, aur payment jaane ke baad phir se sign out kare.',
  '{n} payments taken on this device are not in the gym’s records yet. Ask the gym owner to sign in here once, with internet, and to sign out again after they are sent.':
    'Is device par li gayi {n} payments abhi gym ke record mein nahi hain. Gym owner se kaho ki internet ke saath yahan ek baar sign in kare, aur payments jaane ke baad phir se sign out kare.',
  '1 thing saved on this device is not in the gym’s records yet. Ask the gym owner to sign in here once, with internet, and to sign out again after it is sent.':
    'Is device par save ki gayi 1 cheez abhi gym ke record mein nahi hai. Gym owner se kaho ki internet ke saath yahan ek baar sign in kare, aur sab jaane ke baad phir se sign out kare.',
  '{n} things saved on this device are not in the gym’s records yet. Ask the gym owner to sign in here once, with internet, and to sign out again after they are sent.':
    'Is device par save ki gayi {n} cheezein abhi gym ke record mein nahi hain. Gym owner se kaho ki internet ke saath yahan ek baar sign in kare, aur sab jaane ke baad phir se sign out kare.',
  'That demo gym is no longer available. Start a new one below.': 'Woh demo gym ab nahi hai. Neeche naya demo shuru karo.',
  'Starting your demo gym…': 'Aapka demo gym shuru ho raha hai…',
  'Try again': 'Phir se try karo',
  'Open the demo without the shop. It works without internet.': 'Shop ke bina demo kholo. Yeh bina internet ke chalta hai.',
  'Something went wrong. Please try again.': 'Kuch gadbad ho gayi. Phir se try karo.',
  'Your mobile number': 'Aapka mobile number',
  'PIN (6 digits)': 'PIN (6 digit)',
  // R-450: was "(Settings → Staff & sign-in)", a page staff cannot open; only an owner makes codes.
  'No PIN yet? Ask your gym owner for a sign-in code, and type it here.':
    'Abhi PIN nahi hai? Gym owner se sign-in code maango aur yahan daalo.',
  'Signing in…': 'Sign in ho raha hai…',
  'Need help? Email MettleUp at': 'Madad chahiye? MettleUp ko is email par likho:',
  'Type a 10-digit mobile number, like 98290 12345.': '10-digit mobile number daalo, jaise 98290 12345.',
  'Type your 6-digit PIN, or the code your gym owner gave you.': 'Apna 6-digit PIN daalo, ya gym owner ka diya hua code daalo.',
  'Gym name': 'Gym ka naam',
  'Your name': 'Aapka naam',
  'You sign in with this number on any phone or computer.': 'Isi number se aap kisi bhi phone ya computer par sign in karenge.',
  'Choose a 6-digit PIN': '6-digit PIN chuno',
  'Type the PIN again': 'PIN dobara daalo',
  'You sign in with your mobile number and this PIN. Keep it private.': 'Aap mobile number aur is PIN se sign in karenge. Ise kisi ko mat batao.',
  'Your PIN must be 6 digits.': 'PIN 6 digit ka hona chahiye.',
  'Don’t use the same digit six times. Pick a PIN that is hard to guess.': 'Ek hi digit 6 baar mat daalo, jaise 111111. Aisa PIN chuno jo koi guess na kar sake.',
  'Don’t use digits in order, like 123456 or 654321. Pick a PIN that is hard to guess.':
    'Ek ke baad ek digit mat daalo, jaise 123456 ya 654321. Aisa PIN chuno jo koi guess na kar sake.',
  'Don’t use the end of your mobile number. Pick a PIN that is hard to guess.':
    'Mobile number ke aakhri 6 digit mat daalo. Aisa PIN chuno jo koi guess na kar sake.',
  'The two PINs are not the same. Type the same PIN in both boxes.': 'Dono PIN alag hain. Dono box mein ek hi PIN daalo.',
  'Type your gym’s name.': 'Apne gym ka naam daalo.',
  'Type your name.': 'Apna naam daalo.',
  // R-450: the tick-box line on the set-up form ({terms} and {agreement} are the two links, kept in English).
  // Legal wording, a translation only: the owner said "yes" to these exact words on 11 Nov 2026.
  'I agree to the MettleUp {terms} and the {agreement}.': 'Main MettleUp ke {terms} aur {agreement} se sehmat hoon.',
  'Tick the box to agree to the terms. Then tap “Create my gym” again.':
    'Terms maanne ke liye box par tick karo. Phir “Gym banao” dobara dabao.',
  // F187 (R-383): a code on WhatsApp for Forgot PIN and the new-gym number check.
  'Forgot your PIN? Get a code on WhatsApp': 'PIN bhool gaye? WhatsApp par code lo',
  'Forgot your PIN?': 'PIN bhool gaye?',
  // R-448: the ways back in besides WhatsApp (auth/signin.ts OTHER_WAYS).
  'Other ways back in': 'Wapas aane ke aur tareeke',
  '1. Signed in on another phone, computer or browser? There, open Staff & sign-in (on a phone: More; on a computer: Settings → Sign-in & data). Next to your name, tap “Make sign-in code”. Then type that code on Sign in, in the PIN box.':
    '1. Kisi aur phone, computer ya browser par sign in hain? Wahan Staff & sign-in kholo (phone par: More; computer par: Settings → Sign-in & data). Apne naam ke aage “Make sign-in code” dabao. Phir woh code Sign in par PIN wale box mein likho.',
  '2. Another owner of your gym can make a code for you the same way. Front desk staff: ask your gym owner for a code.':
    '2. Aapke gym ka koi aur owner bhi isi tarah aapke liye code bana sakta hai. Front desk staff: gym owner se code maango.',
  '3. Not signed in anywhere? Ask us to call you. We confirm that it is you, then give you a sign-in code.':
    '3. Kahin bhi sign in nahi hain? Humse call maango. Hum pakka karenge ki aap hi hain, phir sign-in code denge.',
  'You can also email contact@mettleup.fit with your gym name and mobile number.': 'Aap apne gym ka naam aur mobile number contact@mettleup.fit par email bhi kar sakte hain.',
  // R-1194: "Ask MettleUp to call me" (auth/callAsk.ts).
  'Ask MettleUp to call me': 'MettleUp se call maango',
  'Your gym’s name': 'Aapke gym ka naam',
  'When can we call you?': 'Hum aapko kab call karein?',
  'Mobile number you sign in with': 'Jis mobile number se aap sign in karte hain',
  'Any time, 8 am to 10 pm': 'Kabhi bhi, 8 am se 10 pm',
  'Morning, 8 am to 12 noon': 'Subah, 8 se 12 baje tak',
  'Afternoon, 12 noon to 5 pm': 'Dopahar, 12 se 5 baje tak',
  'Evening, 5 pm to 10 pm': 'Shaam, 5 se raat 10 baje tak',
  'Another number, if you lost that one (optional)': 'Doosra number, agar woh number kho gaya hai (zaroori nahi)',
  Send: 'Bhejo',
  'We got your request. We will call you.': 'Aapki request mil gayi. Hum aapko call karenge.',
  'You chose: {when}. If that time is over for today, we call tomorrow.': 'Aapne chuna: {when}. Agar aaj ka woh time nikal gaya hai, toh hum kal call karenge.',
  'We first call the mobile number that is saved for your gym.': 'Hum pehle us mobile number par call karenge jo aapke gym ke liye save hai.',
  'We ask a few questions about your gym. We never ask for your PIN, an OTP or money.':
    'Hum aapke gym ke baare mein kuch sawaal poochhenge. Hum PIN, OTP ya paise kabhi nahi maangte.',
  'We could not confirm that we got your request. Check your internet and tap Send again, or email contact@mettleup.fit.':
    'Pata nahi chala ki aapki request humein mili ya nahi. Apna internet dekho aur “Bhejo” dobara dabao, ya contact@mettleup.fit par email karo.',
  'Your request was not sent, because we got too many requests today. Email contact@mettleup.fit.': 'Aapki request nahi gayi, kyunki aaj humein bahut saari request mili hain. contact@mettleup.fit par email karo.',
  'Your request was not sent, because too many came from here today. Email contact@mettleup.fit.': 'Aapki request nahi gayi, kyunki aaj yahan se bahut saari request aa chuki hain. contact@mettleup.fit par email karo.',
  'After you sign in with a code, you can choose a new PIN straight away.': 'Code se sign in karne ke baad aap turant naya PIN chun sakte hain.',
  // ── R-1188: known devices (auth/newPinWords.ts), and "Change number" (auth/changeNumber.ts) ──
  'Your new PIN is waiting': 'Aapka naya PIN wait par hai',
  'This phone or computer is new for your login. To keep your gym safe, your new PIN starts on {when}.':
    'Yeh phone ya computer aapke login ke liye naya hai. Aapke gym ki safety ke liye naya PIN {when} se chalega.',
  'Your old PIN still works until then.': 'Tab tak aapka purana PIN chalega.',
  'You have no PIN until then. The fastest way in is a sign-in code from an owner of your gym.':
    'Tab tak aapka koi PIN nahi hai. Sabse jaldi andar aane ke liye apne gym ke owner se sign-in code lo.',
  'Do you need it now?': 'Abhi chahiye?',
  'Open MettleUp on a phone or computer where you are signed in. Tap “Yes, let it in”.':
    'Jis phone ya computer par aap sign in hain, wahan MettleUp kholo. “Haan, aane do” dabao.',
  'Another owner of your gym can tap it too, or make you a sign-in code.':
    'Aapke gym ka doosra owner bhi yeh daba sakta hai, ya aapko sign-in code de sakta hai.',
  'Your gym owner can tap it too, or make you a sign-in code.': 'Aapke gym ke owner bhi yeh daba sakte hain, ya aapko sign-in code de sakte hain.',
  'Another owner of your gym can make you a sign-in code.': 'Aapke gym ka doosra owner aapko sign-in code de sakta hai.',
  'Your gym owner can make you a sign-in code.': 'Aapke gym ke owner aapko sign-in code de sakte hain.',
  'Not signed in anywhere? Ask us to call you. We confirm that it is you, then give you a sign-in code.':
    'Kahin bhi sign in nahi hain? Humse call maango. Hum pakka karenge ki aap hi hain, phir sign-in code denge.',
  'You can close this page. Sign in with your new PIN between {when} and {end}.': 'Aap yeh page band kar sakte hain. {when} aur {end} ke beech naye PIN se sign in karo.',
  'It was stopped on a phone or computer that is signed in. Your old PIN still works. If you asked for the new PIN, get a sign-in code from an owner, or ask us to call you.': 'Ise ek signed-in phone ya computer se roka gaya. Purana PIN abhi bhi chalega. Agar naya PIN aapne hi maanga tha, to owner se sign-in code lo, ya humse call maango.',
  'It was stopped on a phone or computer that is signed in. If you asked for the new PIN, get a sign-in code from an owner, or ask us to call you.': 'Ise ek signed-in phone ya computer se roka gaya. Agar naya PIN aapne hi maanga tha, to owner se sign-in code lo, ya humse call maango.',
  'It was stopped on a phone or computer that is signed in. Your old PIN still works. If you asked for the new PIN, ask your gym owner for a sign-in code.': 'Ise ek signed-in phone ya computer se roka gaya. Purana PIN abhi bhi chalega. Agar naya PIN aapne hi maanga tha, to apne gym ke owner se sign-in code lo.',
  'It was stopped on a phone or computer that is signed in. If you asked for the new PIN, ask your gym owner for a sign-in code.': 'Ise ek signed-in phone ya computer se roka gaya. Agar naya PIN aapne hi maanga tha, to apne gym ke owner se sign-in code lo.',
  'If you still need a new PIN, go back and tap “Forgot your PIN?” again.': 'Agar naya PIN abhi bhi chahiye, to wapas jao aur “PIN bhool gaye?” phir se dabao.',
  'We cannot reach MettleUp. This page tries again by itself.': 'MettleUp se connect nahi ho raha. Yeh page khud phir try karega.',
  'Your new PIN is ready': 'Aapka naya PIN taiyaar hai',
  'Tap “Sign in” to open your gym. Do it before {end}: after that, this new PIN stops working.':
    'Apna gym kholne ke liye “Sign in karo” dabao. {end} se pehle karo: uske baad yeh naya PIN nahi chalega.',
  'Someone asks for a new PIN for your login. Was it you?': 'Koi aapke login ka naya PIN maang raha hai. Kya yeh aap hain?',
  'Someone asks for a new PIN for {name}. Is it {name}?': 'Koi {name} ka naya PIN maang raha hai. Kya yeh {name} hi hain?',
  'Your new PIN was stopped': 'Aapka naya PIN rok diya gaya',
  'This request has ended': 'Yeh request khatam ho gayi',
  'Someone asks for a new PIN and a new mobile number for your login. Was it you?': 'Koi aapke login ka naya PIN aur naya mobile number maang raha hai. Kya yeh aap hain?',
  'Someone asks for a new PIN and a new mobile number for {name}. Is it {name}?': 'Koi {name} ka naya PIN aur naya mobile number maang raha hai. Kya yeh {name} hi hain?',
  'The new PIN for your login works now. Did you ask for it?': 'Aapke login ka naya PIN ab chalega. Kya aapne maanga tha?',
  'The new PIN for {name} works now. Did {name} ask for it?': '{name} ka naya PIN ab chalega. Kya {name} ne maanga tha?',
  'If nobody answers, the new PIN starts on {when}.': 'Agar koi jawab nahi dega, to naya PIN {when} se chalega.',
  'This is a new PIN for your login.': 'Yeh aapke login ka naya PIN hai.',
  'This is a new PIN for {name}.': 'Yeh {name} ka naya PIN hai.',
  'Tap Yes only if you asked for it yourself.': 'Haan tabhi dabao jab aapne hi maanga hai.',
  'Tap Yes only if {name} told you on a call that they asked for it.': 'Haan tabhi dabao jab {name} ne call par bataya ho ki unhone hi maanga hai.',
  'Your new PIN works now.': 'Aapka naya PIN ab chalega.',
  'If that was a mistake, ask again with “Forgot your PIN?”.': 'Agar galti se roka, to “PIN bhool gaye?” se phir maango.',
  'Asked on: {device}, {time}.': 'Yahan se maanga: {device}, {time}.',
  'Nobody has used the new PIN yet. It can be used until {end}.': 'Naya PIN abhi tak kisi ne use nahi kiya. Yeh {end} tak chal sakta hai.',
  'Did someone tell you to send a WhatsApp message or to tap Yes? Tap “No, stop it”.':
    'Kya kisi ne aapse WhatsApp message bhejne ya Haan dabane ko kaha? “Nahi, roko” dabao.',
  'Call {name} first. If {name} did not ask for it, tap “No, stop it”.': 'Pehle {name} ko call karo. Agar {name} ne nahi maanga, to “Nahi, roko” dabao.',
  'This also moves the login to a new mobile number that ends in {end}.': 'Isse login ek naye mobile number par chala jayega, jiske aakhri digit {end} hain.',
  'Yes, let it in': 'Haan, aane do',
  'No, stop it': 'Nahi, roko',
  'Let this phone or computer in?': 'Is phone ya computer ko aane dein?',
  'The new PIN will open your gym, with members, payments and settings.': 'Naye PIN se aapka gym khulega: members, payments aur settings.',
  'The new PIN will open your gym’s front desk, with members and payments.': 'Naye PIN se gym ka front desk khulega: members aur payments.',
  'The new PIN for {name} works now.': '{name} ka naya PIN ab chalega.',
  'Stopped. The new PIN will not work.': 'Rok diya. Naya PIN nahi chalega.',
  'Stopped. The new PIN will not work, and the new number is cancelled.': 'Rok diya. Naya PIN nahi chalega, aur naya number cancel ho gaya.',
  'This was already answered.': 'Iska jawab pehle hi diya ja chuka hai.',
  'This login has changed, so the new PIN will not work. If a new PIN is still needed, tap “Forgot your PIN?” and ask again.':
    'Yeh login badal gaya hai, isliye naya PIN nahi chalega. Agar naya PIN abhi bhi chahiye, to “PIN bhool gaye?” dabao aur phir se maango.',
  'Your answer was not sent. Connect to the internet and tap again.': 'Aapka jawab nahi gaya. Internet on karke phir dabao.',
  'Your new PIN starts on {when}. Your old PIN works until then.\nDo you need it now? Tap “Yes, let it in” where you are signed in, ask another owner for a sign-in code, or tap “Forgot your PIN?” and ask us to call you.':
    'Aapka naya PIN {when} se chalega. Tab tak purana PIN chalega.\nAbhi chahiye? Jahan sign in hain wahan “Haan, aane do” dabao, doosre owner se sign-in code lo, ya “PIN bhool gaye?” dabao aur humse call maango.',
  'Your new PIN starts on {when}. Your old PIN works until then.\nDo you need it now? Tap “Yes, let it in” where you are signed in, or ask your gym owner for a sign-in code.':
    'Aapka naya PIN {when} se chalega. Tab tak purana PIN chalega.\nAbhi chahiye? Jahan sign in hain wahan “Haan, aane do” dabao, ya apne gym ke owner se sign-in code lo.',
  'Your new PIN starts on {when}.\nDo you need it now? Ask another owner for a sign-in code, or tap “Forgot your PIN?” and ask us to call you.':
    'Aapka naya PIN {when} se chalega.\nAbhi chahiye? Doosre owner se sign-in code lo, ya “PIN bhool gaye?” dabao aur humse call maango.',
  'Your new PIN starts on {when}.\nDo you need it now? Ask your gym owner for a sign-in code.':
    'Aapka naya PIN {when} se chalega.\nAbhi chahiye? Apne gym ke owner se sign-in code lo.',
  'This new PIN has ended, because it was not used in time. Tap “Forgot your PIN?” to set a new one, or to ask us to call you.':
    'Yeh naya PIN khatam ho gaya, kyunki time par use nahi hua. Naya PIN rakhne ke liye, ya humse call maangne ke liye, “PIN bhool gaye?” dabao.',
  'This new PIN has ended, because it was not used in time. Tap “Forgot your PIN?” to set a new one, or ask your gym owner for a sign-in code.':
    'Yeh naya PIN khatam ho gaya, kyunki time par use nahi hua. Naya PIN rakhne ke liye “PIN bhool gaye?” dabao, ya apne gym ke owner se sign-in code lo.',
  'Too many tries for this number. Wait until {when}, or ask an owner of your gym for a sign-in code.': 'Is number par bahut baar galat PIN daala gaya. {when} tak ruko, ya apne gym ke kisi owner se sign-in code lo.',
  'When you save, {name} is signed out on every phone and computer, and their PIN stops working. To let them in again, tap “Make sign-in code” and give them the code. Then they choose a new PIN.':
    'Save karte hi {name} har phone aur computer se sign out ho jayenge, aur unka PIN band ho jayega. Unhe wapas laane ke liye “Make sign-in code” dabao aur code do. Phir woh naya PIN chunenge.',
  'Keep using your current number until you confirm the new one. To confirm it, sign out on this same phone or computer, tap “Forgot your PIN?” on the sign-in page, and type the new number. You verify the number on WhatsApp and set a new PIN. If you do not confirm it within 7 days, the new number is cancelled and your current number keeps working.':
    'Jab tak aap naya number confirm nahi karte, apna abhi ka number hi use karo. Confirm karne ke liye isi phone ya computer par sign out karo, sign-in page par “PIN bhool gaye?” dabao aur naya number likho. WhatsApp par number verify karo aur naya PIN rakho. Agar 7 din mein confirm nahi kiya, to naya number cancel ho jayega aur abhi ka number chalta rahega.',
  'Saved, but not active yet. To make it active, sign out on this same phone or computer, tap “Forgot your PIN?” on the sign-in page and type the new number by {day}.':
    'Save ho gaya, par abhi active nahi hai. Active karne ke liye isi phone ya computer par sign out karo, sign-in page par “PIN bhool gaye?” dabao aur {day} tak naya number likho.',
  '{name}’s number is changed. {name} is now signed out. Tap “Make sign-in code” to let them in again.':
    '{name} ka number badal gaya. {name} ab sign out hain. Unhe wapas laane ke liye “Make sign-in code” dabao.',
  'Your new number +91 {phone} is not active yet. To make it active, sign out on this same phone or computer, tap “Forgot your PIN?” on the sign-in page and type the new number by {day}. Until then, sign in with your current number.':
    'Aapka naya number +91 {phone} abhi active nahi hai. Active karne ke liye isi phone ya computer par sign out karo, sign-in page par “PIN bhool gaye?” dabao aur {day} tak naya number likho. Tab tak apne abhi ke number se sign in karo.',
  Answer: 'Jawab do',
  'Can’t use WhatsApp? Other ways back in': 'WhatsApp nahi chal raha? Wapas aane ke aur tareeke',
  'We send a 6-digit code to your mobile number on WhatsApp. Then you choose a new PIN.':
    'Hum aapke mobile number par WhatsApp se 6-digit code bhejenge. Phir aap naya PIN chunenge.',
  'If {phone} has an account, a code is on its way on WhatsApp. It works for 10 minutes.':
    'Agar {phone} ka account hai, to WhatsApp par code aa raha hai. Yeh 10 minute tak chalega.',
  'Code from WhatsApp': 'WhatsApp wala code',
  'Type the 6-digit code from WhatsApp.': 'WhatsApp wala 6-digit code daalo.',
  'Choose a new 6-digit PIN': 'Naya 6-digit PIN chuno',
  'Please wait…': 'Thoda ruko…',
  'Set new PIN and sign in': 'Naya PIN rakho aur sign in karo',
  'Send code on WhatsApp': 'WhatsApp par code bhejo',
  'Send a new code': 'Naya code bhejo',
  'Back to sign in': 'Wapas sign in par jao',
  'You sign in with this number. We verify it with a code on WhatsApp.':
    'Aap is number se sign in karenge. Hum WhatsApp par code bhejkar ise verify karte hain.',
  'We sent a 6-digit code to {phone} on WhatsApp. It works for 10 minutes.':
    'Humne {phone} par WhatsApp se 6-digit code bheja hai. Yeh 10 minute tak chalega.',
  'Get code on WhatsApp': 'WhatsApp par code lo',
  // "Verify with WhatsApp" (8 Nov 2026): the person sends us one WhatsApp message (auth/WhatsAppVerify.tsx).
  'Verify with WhatsApp': 'WhatsApp se verify karo',
  'Tick the box to agree to the terms. Then tap “Verify with WhatsApp”.': 'Terms maanne ke liye box par tick karo. Phir “WhatsApp se verify karo” dabao.',
  'First we verify that this mobile number is yours. You send us one WhatsApp message. It is free.':
    'Pehle hum verify karte hain ki yeh mobile number aapka hai. Aap humein ek WhatsApp message bhejenge. Yeh free hai.',
  'What happens': 'Kya hoga',
  '1. WhatsApp opens with a message ready to send.': '1. WhatsApp khulega, message pehle se likha hoga.',
  '2. Tap Send. Do not change the message.': '2. Send dabao. Message mein kuch mat badlo.',
  '3. Come back here. We verify it in a few seconds.': '3. Yahan wapas aao. Hum kuch second mein verify kar lenge.',
  'Send it from the WhatsApp on this number. A message from another number does not work.':
    'Isi number wale WhatsApp se bhejo. Doosre number se aaya message nahi chalega.',
  'Send the message in WhatsApp': 'WhatsApp mein message bhejo',
  'Send it from {phone} to the MettleUp number. Then come back here.': '{phone} se MettleUp number par bhejo. Phir yahan wapas aao.',
  'The message': 'Message',
  'To: MettleUp, {number}': 'Kisko: MettleUp, {number}',
  'Waiting for your message': 'Aapke message ka intezaar hai',
  'This code works for {time} more minutes.': 'Yeh code {time} minute aur chalega.',
  'Waiting for your message. The code works for {time} more minutes.': 'Aapke message ka intezaar hai. Code {time} minute aur chalega.',
  'Open WhatsApp again': 'WhatsApp dobara kholo',
  'Open WhatsApp': 'WhatsApp kholo',
  'WhatsApp did not open? Send "{text}" to {number} yourself.': 'WhatsApp nahi khula? "{text}" khud {number} par bhejo.',
  // R-448: back on the page after WhatsApp.
  // R-658: the "came back" phases (WhatsAppVerify.tsx WAIT_WORDS).
  'Verifying your number…': 'Aapka number verify ho raha hai…',
  'This takes a few seconds.': 'Isme bas kuch second lagte hain.',
  'Verifying your number… The code works for {time} more minutes.': 'Aapka number verify ho raha hai… Code {time} minute aur chalega.',
  'Still waiting for your WhatsApp message…': 'Aapke message ka abhi bhi intezaar hai…',
  'Still waiting for your WhatsApp message. The code works for {time} more minutes.': 'Aapke message ka abhi bhi intezaar hai. Code {time} minute aur chalega.',
  'We have not got your message yet': 'Aapka message abhi tak nahi mila',
  'In WhatsApp, make sure the message to MettleUp was sent. If it was not, tap “Open WhatsApp again” and tap Send.':
    'WhatsApp mein dekho ki MettleUp ko message gaya ya nahi. Agar nahi gaya, to “WhatsApp dobara kholo” dabao aur Send dabao.',
  'On your phone, make sure the message to MettleUp was sent in WhatsApp. If it was not, scan the code again and tap Send.':
    'Apne phone par WhatsApp mein dekho ki MettleUp ko message gaya ya nahi. Agar nahi gaya, to code dobara scan karo aur Send dabao.',
  'Use a different number': 'Doosra number daalo',
  'QR code that opens WhatsApp with the message ready': 'QR code jo WhatsApp mein likha hua message kholta hai',
  'Scan with the phone that has {phone}': 'Us phone se scan karo jismein {phone} hai',
  '1. Open the camera on that phone and point it at the code.': '1. Us phone ka camera kholo aur code ki taraf rakho.',
  '2. WhatsApp opens with the message ready. Tap Send.': '2. WhatsApp mein message likha hua khulega. Send dabao.',
  '3. This page turns green by itself.': '3. Yeh page apne aap green ho jayega.',
  'No camera? Send "{text}" to {number} on WhatsApp.': 'Camera nahi hai? WhatsApp par {number} ko "{text}" bhejo.',
  'Number verified': 'Number verify ho gaya',
  '{phone} is yours.': '{phone} aapka hi hai.',
  'Save new PIN': 'Naya PIN save karo',
  'We got your message from a different number. Send it from the WhatsApp on {phone}.':
    'Aapka message doosre number se aaya. {phone} wale WhatsApp se bhejo.',
  'This code has run out. Tap "Verify with WhatsApp" to get a new one.':
    'Yeh code khatam ho gaya. Naya code lene ke liye "WhatsApp se verify karo" dabao.',
  'We could not find the code in your message. Tap "Open WhatsApp again" and send it without changes.':
    'Aapke message mein code nahi mila. "WhatsApp dobara kholo" dabao aur bina badle bhejo.',
  'Too many tries for this number. Wait an hour, then try again.': 'Is number se bahut baar try hua. Ek ghanta ruko, phir try karo.',
  'Can’t reach the internet. We keep trying when it is back.': 'Internet nahi mil raha. Internet aate hi hum verify karte rahenge.',
  'You tapped "Verify with WhatsApp" a moment ago. Wait {n} seconds, then try again.':
    'Aapne abhi "WhatsApp se verify karo" dabaya tha. {n} second ruko, phir try karo.',
  'You tapped "Verify with WhatsApp" a moment ago. Wait 1 second, then try again.':
    'Aapne abhi "WhatsApp se verify karo" dabaya tha. 1 second ruko, phir try karo.',
  'Verifying by WhatsApp is not working right now. Please try again later.': 'WhatsApp se verify abhi nahi chal raha. Thodi der baad try karo.',
  'This verification has run out. Tap "Verify with WhatsApp" to verify your number again.':
    'Yeh check khatam ho gaya. Number dobara verify karne ke liye "WhatsApp se verify karo" dabao.',
  'You sign in with this number. You verify it by sending us one WhatsApp message. It is free.':
    'Aap is number se sign in karenge. Ise verify karne ke liye humein ek WhatsApp message bhejo. Yeh free hai.',
  'Sign in instead': 'Iske badle sign in karo',
  'Setting up…': 'Gym ban raha hai…',
  'Create my gym': 'Gym banao',
  'Your members and payments are kept online. They stay safe if a phone or computer breaks.':
    'Aapke members aur payments online rakhe jaate hain. Phone ya computer kharab ho jaye, tab bhi sab safe rahta hai.',
  Language: 'Bhasha',

  // ── Gym ready (after Create my gym) ────────────────────────────────────
  'Your gym is ready': 'Aapka gym taiyaar hai',
  'Members type this code in the MettleUp app to join your gym.': 'Members MettleUp app mein yeh code daal kar aapke gym se judte hain.',
  'Gym code': 'Gym code',
  'Copy code': 'Code copy karo',
  'Code copied.': 'Code copy ho gaya.',
  'Join link': 'Join link',
  Share: 'Share karo',
  'Copy link': 'Link copy karo',
  'Link copied.': 'Link copy ho gaya.',
  'Members can also scan this QR with their phone camera. The link opens the MettleUp app on your gym.':
    'Members phone ke camera se yeh QR bhi scan kar sakte hain. Link MettleUp app mein aapka gym khol deta hai.',
  'Open the QR poster': 'QR poster kholo',
  Done: 'Ho gaya',
  'This browser blocked copying. Select the text and copy it.': 'Is browser ne copy rok diya. Text select karke copy karo.',

  // ── Get started (R-526: the Set up your gym page) ───────────────────────
  'Finish these steps and your gym is ready for members.': 'Yeh kaam poore karo, phir aapka gym members ke liye taiyaar hai.',
  'All done. Your gym is ready for members.': 'Sab ho gaya. Aapka gym members ke liye taiyaar hai.',
  '{done} of {total} steps done': '{total} mein se {done} kaam ho gaye',
  '{done} of {total}': '{total} mein se {done}',
  'Move this page to the bottom of the menu': 'Yeh page menu mein neeche le jao',
  'Show this page at the top of the menu again': 'Yeh page phir se menu mein upar dikhao',
  'You can still open it from Your gym in the menu.': 'Aap ise menu mein "Aapka gym" se kabhi bhi khol sakte hain.',
  '{done} of {total} done': '{total} mein se {done} ho gaye',
  'Add your plans': 'Apne plans daalo',
  'Set the price of each plan and the joining fee.': 'Har plan ka daam aur joining fee set karo.',
  'Bring in your members': 'Apne members jodo',
  'Add them one by one, or bring in an Excel list, like one saved from your old gym software.':
    'Ek ek karke jodo, ya Excel list laao, jaise purane gym software se save ki hui.',
  'Add your logo and colours': 'Apna logo aur rang daalo',
  'Members see your logo and colours in their app.': 'Members ko unki app mein aapka logo aur rang dikhta hai.',
  // R-523 (owner, 14 Nov 2026): staff and trainers.
  'Add your staff and trainers': 'Staff aur trainers jodo',
  'They sign in with their own mobile number and a code. A trainer sees only their own members.':
    'Woh apne mobile number aur ek code se sign in karte hain. Trainer sirf apne members dekhte hain.',
  'Print the check-in poster': 'Check-in poster print karo',
  'Members scan it at the desk to check themselves in.': 'Members desk par ise scan karke khud check-in karte hain.',
  'Send members the app link': 'Members ko app ka link bhejo',
  'This ticks itself when your first member joins in the app.': 'Pehla member app mein judte hi yeh khud tick ho jayega.',
  // R-525: gym timings step; the "web page" hints show only once the gym web page is live.
  // R-950: the gym's phone number step (after the logo, before staff).
  'Add your gym’s phone number': 'Apne gym ka phone number daalo',
  'People who are not on your member list use it to reach you.': 'Jo log aapki member list mein nahi hain, woh isse aap tak pahunchte hain.',
  'Set your gym timings': 'Gym ki timings set karo',
  'Members see when you are open in their app.': 'Members ko unki app mein dikhta hai ki gym kab khula hai.',
  'Members see when you are open in their app, and your web page shows it too.':
    'Members ko unki app mein dikhta hai ki gym kab khula hai, aur aapke web page par bhi dikhta hai.',
  'Set the price of each plan and the joining fee. Your web page shows them too.':
    'Har plan ka daam aur joining fee set karo. Aapke web page par bhi yeh dikhte hain.',
  // R-571: the one journey "Let people find and join your gym online" (getStarted.ts, ui/screens/OnlineJourney.tsx).
  'Let people find and join your gym online': 'Logon ko online aapka gym dhoondhne aur join karne do',
  'Let people join your gym online': 'Logon ko online aapke gym mein join karne do',
  'Make your free web page, share your one link and QR poster, and see how people pay.':
    'Apna free web page banao, apna ek link aur QR poster share karo, aur dekho log paise kaise denge.',
  'Share your join link and QR poster, and see how people pay.': 'Apna join link aur QR poster share karo, aur dekho log paise kaise denge.',
  'Back to “{step}”': '“{step}” par wapas jao',
  'Three parts, in order: your free web page, your one link and QR poster, and how people pay.':
    'Teen hisse, isi kram mein: aapka free web page, aapka ek link aur QR poster, aur log paise kaise denge.',
  'Two parts, in order: your join link and QR poster, and how people pay.':
    'Do hisse, isi kram mein: aapka join link aur QR poster, aur log paise kaise denge.',
  'Your free web page': 'Aapka free web page',
  'Your one link and QR poster': 'Aapka ek link aur QR poster',
  'Your join link and QR poster': 'Aapka join link aur QR poster',
  'Your join link works once your gym has at least one plan that people can pick. Add one in Plans.':
    'Aapka join link tab chalega jab aapke gym mein kam se kam ek aisa plan ho jo log chun sakein. Plans mein ek plan jodo.',
  'Open Plans': 'Plans kholo',
  'This is your gym’s one link. It opens your web page on a phone or a computer, and its “Become a member” button opens your join form.':
    'Yeh aapke gym ka ek hi link hai. Yeh phone ya computer par aapka web page kholta hai, aur uska “Become a member” button aapka join form kholta hai.',
  'This is your gym’s one link. People open it on a phone or a computer, pick a plan and send you their details.':
    'Yeh aapke gym ka ek hi link hai. Log ise phone ya computer par kholte hain, plan chunte hain aur aapko apni details bhejte hain.',
  'Once your page is on, this link and the poster show your page instead. A poster you print now keeps working.':
    'Jab aapka page chalu hoga, tab yeh link aur poster aapka page dikhayenge. Jo poster aap abhi print karenge, woh bhi chalta rahega.',
  'Google Maps': 'Google Maps',
  'You have shared your link.': 'Aapne apna link share kar diya hai.',
  'How people pay': 'Log paise kaise denge',
  'Pay at the gym desk': 'Gym ke desk par paise dena',
  'People who ask to join online pay at your desk on their first visit. Then you make them a member on Today.':
    'Jo log online join karne ke liye poochte hain, woh pehli baar aane par aapke desk par paise dete hain. Phir aap Today par unhe member banate hain.',
  'UPI at the desk': 'Desk par UPI',
  'Your UPI ID {upi} is saved. When the desk collects a payment, it can show a UPI QR with the amount, and people scan it with any UPI app.':
    'Aapka UPI ID {upi} save hai. Jab desk payment leta hai, tab woh amount ke saath UPI QR dikha sakta hai, aur log use kisi bhi UPI app se scan karte hain.',
  'Add your gym’s UPI ID in Settings, under Gym details. Then the desk can show a UPI QR with the amount when people pay.':
    'Settings mein Gym details ke neeche apne gym ka UPI ID daalo. Phir log jab pay karenge, tab desk amount ke saath UPI QR dikha sakta hai.',
  'Pay online when they join': 'Join karte waqt online paise dena',
  'Connect your Razorpay or Cashfree account in Payments, then switch on “Take payments when people join online”. The money goes straight to your own account.':
    'Payments mein apna Razorpay ya Cashfree account jodo, phir “Online join karne walon se payment lo” chalu karo. Paisa seedha aapke apne account mein aata hai.',
  'Open Payments': 'Payments kholo',
  'This step is done. You can come back here at any time.': 'Yeh step ho gaya. Aap kabhi bhi yahan wapas aa sakte hain.',
  'MettleUp makes a free web page for your gym at join.mettleup.fit. It shows your fees, timings, photos and address. People can send you a question there, or tap “Become a member” to ask to join.':
    'MettleUp join.mettleup.fit par aapke gym ka free web page banata hai. Usmein aapki fees, timings, photos aur address dikhte hain. Log wahan aapko sawaal bhej sakte hain, ya join karne ke liye “Become a member” dabate hain.',
  'MettleUp has taken your page down, so visitors cannot see it. Open your page to read MettleUp’s note.':
    'MettleUp ne aapka page hata diya hai, isliye visitors use nahi dekh sakte. MettleUp ka note padhne ke liye apna page kholo.',
  'Open your page': 'Apna page kholo',
  'Your page is on. People can open it at {address}.': 'Aapka page chalu hai. Log ise {address} par khol sakte hain.',
  'Edit your page': 'Apna page badlo',
  'Turn off my page': 'Mera page band karo',
  'Your web page is off. Your one link below opens the join form instead.':
    'Aapka web page band hai. Neeche wala aapka ek link uski jagah join form kholta hai.',
  'To turn it on, open your page, tick “Show my page to visitors” and save.':
    'Ise chalu karne ke liye apna page kholo, “Show my page to visitors” par tick karo aur save karo.',
  'Turn my page on': 'Mera page chalu karo',
  'Your page is saved but not on yet. Open it, tick “Show my page to visitors” and save.':
    'Aapka page save hai, par abhi chalu nahi hai. Ise kholo, “Show my page to visitors” par tick karo aur save karo.',
  'Your page is not made yet. Add a few lines about your gym, what it has and some photos, then publish it.':
    'Aapka page abhi bana nahi hai. Apne gym ke baare mein kuch lines, gym mein kya kya hai, aur kuch photos daalo, phir ise publish karo.',
  'Finish my page': 'Mera page poora karo',
  'Make my page': 'Mera page banao',
  'It is your choice. You can turn your page on or off here at any time.':
    'Yeh aapki marzi hai. Aap yahan kabhi bhi apna page chalu ya band kar sakte hain.',
  'Your page is off.': 'Aapka page band hai.',
  'Your page could not be turned off. Check your internet and try again.':
    'Aapka page band nahi ho paaya. Internet check karke phir try karo.',
  'Turn off your web page?': 'Apna web page band karna hai?',
  'Turning off…': 'Band ho raha hai…',
  'Visitors then see that the page is not here, and links or posters with your page address stop working until you turn it on again. Your one link then opens the join form instead.':
    'Phir visitors ko dikhega ki page yahan nahi hai, aur aapke page address wale links ya posters tab tak kaam nahi karenge jab tak aap ise phir se chalu nahi karte. Phir aapka ek link uski jagah join form kholega.',
  done: 'ho gaya',
  Open: 'Kholo',
  'Mark “{step}” as done': '“{step}” par tick karo',
  'Mark done': 'Tick karo',
  'Next step: {step}': 'Agla kadam: {step}',
  'This is the last step on the list.': 'List ka yeh aakhri kadam hai.',
  'Back to the list': 'List par wapas jao',

  // ── Today ──────────────────────────────────────────────────────────────
  'Quick actions': 'Jaldi ke kaam',
  'New member': 'Naya member',
  'Collect dues': 'Baaki fees lo',
  'Check in': 'Check-in',
  'Shop orders': 'Shop ke orders',
  'New enquiry': 'Nayi enquiry',
  'Add expense': 'Kharcha likho',
  'Invite poster': 'Invite poster',
  'Change buttons': 'Buttons badlo',
  'Quick buttons': 'Jaldi ke buttons',
  'Pick up to {max} buttons and put them in order. Staff see only the ones they may use.':
    'Zyada se zyada {max} buttons chuno aur line mein lagao. Staff ko sirf woh dikhenge jo woh use kar sakte hain.',
  "Today's collection": 'Aaj ki collection',
  'This month {amount}': 'Is mahine {amount}',
  'Active members': 'Chalu members',
  'With a running plan': 'Jinka plan chal raha hai',
  'Ending today': 'Aaj khatam',
  'Last day of their plan': 'Plan ka aakhri din',
  'Ending in 1-3 days': '1-3 din mein khatam',
  'Renew them now': 'Abhi renew karwao',
  'Ending in 4-7 days': '4-7 din mein khatam',
  'Remind them this week': 'Is hafte yaad dilao',
  'Ending in 8-15 days': '8-15 din mein khatam',
  'Coming up': 'Aage aane wale',
  Expired: 'Khatam ho gaya',
  '{n} in the last {days} days': 'Pichhle {days} din mein {n}',
  'Fees due': 'Baaki fees',
  '1 member': '1 member',
  '{n} members': '{n} members',
  '1 member. Booked, not started: {amount}': '1 member. Book hua, shuru nahi hua: {amount}',
  '{n} members. Booked, not started: {amount}': '{n} members. Book hua, shuru nahi hua: {amount}',
  'Birthdays today': 'Aaj ke birthday',
  'Send a wish': 'Wish bhejo',
  'Came in today': 'Aaj ke check-in',
  'Open the register': 'Register kholo',
  'Enquiries to call': 'Enquiry ko call karo',
  'Follow-ups due': 'Follow-up baaki hain',
  'See all': 'Sab dekho',
  'Talk to these members': 'In members se baat karo',
  'No membership': 'Koi membership nahi',
  'Every member with a running plan is coming as usual, or is on a freeze.': 'Jinka plan chal raha hai, woh sab roz ki tarah aa rahe hain, ya unka freeze chal raha hai.',
  'Nobody is on this list now': 'Abhi is list mein koi nahi hai',
  'Fewer than half of your members are checked in. So this list can show only members who come often. Check in more members to see who else stays away.':
    'Aapke aadhe se kam members ka check-in hota hai. Isliye yeh list sirf unhe dikha sakti hai jo aksar aate hain. Zyada members ka check-in karein, tab dikhega aur kaun nahi aa raha.',
  'Nobody checked in from {from} to {to}. These days do not count as staying away. If members did come, add their visits.':
    '{from} se {to} tak kisi ka check-in nahi hua. Yeh din gine nahi jaate. Agar members aaye the, toh unke visits add karo.',
  'Start checking members in': 'Members ka check-in shuru karo',
  'After a few days of check-ins, this fills in by itself.': 'Kuch din ke check-in ke baad yeh apne aap bhar jayega.',
  // Launch audit 3 Nov 2026: came in today with a problem; Monday's summary.
  'They checked in today. Ask them to renew or pay before they leave.':
    'Ye aaj gym aaye. Jaane se pehle renew ya payment ke liye bolo.',
  '{n} more in the register.': 'Register mein {n} aur hain.',
  'Plan ended {date}': 'Plan {date} ko khatam',
  'No plan bought': 'Koi plan nahi liya',
  'No running plan today': 'Aaj koi plan chalu nahi',
  'Last week at your gym': 'Pichhle hafte aapka gym',
  'Send last week’s money, plans sold and check-ins to yourself or your partner on WhatsApp.':
    'Pichhle hafte ka paisa, bike plan aur check-in WhatsApp par khud ko ya partner ko bhejo.',
  'Share on WhatsApp': 'WhatsApp par bhejo',
  'Everyone has paid': 'Sabne paise de diye',
  'Nothing to collect now': 'Abhi kuch lena baaki nahi',
  '{amount} due': '{amount} baaki',
  'Messages to send': 'Bhejne wale messages',
  '1 birthday today': 'Aaj 1 birthday hai',
  '{n} birthdays today': 'Aaj {n} birthday hain',
  'Send wishes': 'Wish bhejo',
  '1 plan ends in the next 7 days': 'Agle 7 din mein 1 plan khatam ho raha hai',
  '{n} plans end in the next 7 days': 'Agle 7 din mein {n} plan khatam ho rahe hain',
  // F592 (today-rows-end): who is left to write to, and a join request that waits until a day.
  '1 more member to remind before their plan ends': 'Plan khatam hone se pehle 1 aur member ko yaad dilana hai',
  '{n} more members to remind before their plan ends': 'Plan khatam hone se pehle {n} aur members ko yaad dilana hai',
  '1 more birthday wish to send today': 'Aaj 1 aur birthday wish bhejni hai',
  '{n} more birthday wishes to send today': 'Aaj {n} aur birthday wish bhejni hain',
  'Call later': 'Baad mein call karo',
  'Call {name} later': '{name} ko baad mein call karo',
  'Until that day, {name} is not on Today. The request stays in Enquiries.': 'Us din tak {name} Today par nahi dikhenge. Request Enquiries mein rahegi.',
  'Pick a day after today.': 'Aaj ke baad ka din chuno.',
  '{name} is back on Today on {date}.': '{name} {date} ko Today par wapas dikhenge.',
  'Renewed, starts {day}': 'Renew ho gaya, {day} se shuru',
  'Remind them': 'Yaad dilao',
  Message: 'Message karo',

  // ── Join code card (Today, Invite) ─────────────────────────────────────
  'The member app and shop are not turned on yet. Only an owner can turn them on.':
    'Member app aur shop abhi chalu nahi hain. Sirf owner inhe chalu kar sakta hai.',
  'Let members order from your gym in the MettleUp app.': 'Members ko MettleUp app mein aapke gym se order karne do.',
  'Turn on the shop to get your gym code. It comes with 12 sample products you can change or delete.':
    'Gym code paane ke liye shop chalu karo. Ismein 12 sample products aate hain, jinhe aap badal ya hata sakte hain.',
  'Turning on…': 'Chalu ho raha hai…',
  'Turn on the shop': 'Shop chalu karo',
  'Members join in the MettleUp app with this gym code:': 'Members is gym code se MettleUp app mein judte hain:',
  Copied: 'Copy ho gaya',
  'This browser blocked copying. The code is selected. Press Ctrl+C to copy it.':
    'Is browser ne copy rok diya. Code select ho gaya hai. Copy karne ke liye Ctrl+C dabao.',
  'The easiest way for members to join is your gym’s link: they tap it, and they are in the app. They can also type this code on the app’s Gym tab.':
    'Members ke judne ka sabse aasaan tareeka aapke gym ka link hai: woh tap karte hain aur app mein jud jaate hain. Woh app ke Gym tab par yeh code bhi daal sakte hain.',
  'When members order from your shop in the app, the orders show up in Shop.':
    'Jab members app mein aapki shop se order karte hain, woh orders Shop mein dikhte hain.',
  'Send link on WhatsApp': 'WhatsApp par link bhejo',
  'Invite & QR poster': 'Invite aur QR poster',
  'No internet right now. The code still works. New orders show up when the internet is back.':
    'Abhi internet nahi hai. Code phir bhi chalega. Internet aate hi naye orders dikhenge.',

  // ── Members ────────────────────────────────────────────────────────────
  'Who has the MettleUp app on their phone': 'Kiske phone mein MettleUp app hai',
  '+ Add member': '+ Member jodo',
  'Import from Excel': 'Excel se laao',
  'Which members': 'Kaunse members',
  'All members': 'Saare members',
  'Joined in the app': 'App mein jude',
  'Search name or mobile number': 'Naam ya mobile number se dhoondo',
  'Filter by batch': 'Batch se chhaanto',
  'All batches ({n})': 'Saare batch ({n})',
  'No batch ({n})': 'Koi batch nahi ({n})',
  'Filter members': 'Members chhaanto',
  All: 'Sab',
  Expiring: 'Khatam hone wale',
  Active: 'Chalu',
  'Has dues': 'Fees baaki',
  'PT ending': 'PT khatam ho raha',
  Archived: 'Archive kiye hue',
  Upcoming: 'Aane wala',
  Cancelled: 'Cancel ho gaya',
  'WhatsApp all {n}, one by one': 'Sabhi {n} ko WhatsApp karo, ek ek karke',
  'Nobody matches that': 'Aisa koi nahi mila',
  'No members yet': 'Abhi koi member nahi',
  'Nobody on the list fits this filter right now.': 'Abhi is filter mein koi member nahi hai.',
  'Show all members': 'Saare members dikhao',
  'Nobody in this batch fits this filter. Pick “All batches” to see everyone.':
    'Is batch mein is filter wala koi nahi hai. Sabko dekhne ke liye “Saare batch” chuno.',
  'Try part of a name, or the last four digits of their mobile number.': 'Naam ka thoda hissa daalo, ya mobile number ke aakhri 4 digit.',
  'Add your first member. Then you can sell them a membership.': 'Apna pehla member jodo. Phir aap unhe membership de sakte hain.',
  Member: 'Member',
  Status: 'Status',
  Plan: 'Plan',
  Expires: 'Khatam kab',
  'Last visit': 'Aakhri baar aaye',
  Dues: 'Baaki',
  never: 'kabhi nahi',
  'Batch: {name}': 'Batch: {name}',

  // ── Add member ─────────────────────────────────────────────────────────
  'Add member': 'Member jodo',
  'Edit member': 'Member badlo',
  Cancel: 'Rehne do',
  'Saving…': 'Save ho raha hai…',
  'Save changes': 'Badlaav save karo',
  'Full name': 'Poora naam',
  Code: 'Code',
  'Mobile number': 'Mobile number',
  'Used to find them, and to send them WhatsApp messages.': 'Isse member ko dhoondte hain, aur WhatsApp message bhejte hain.',
  'Joining date': 'Joining ki taarikh',
  'Gender (optional)': 'Gender (zaroori nahi)',
  'Not stated': 'Nahi bataya',
  Male: 'Purush',
  Female: 'Mahila',
  Other: 'Anya',
  'Date of birth (optional)': 'Janam taarikh (zaroori nahi)',
  'Needed for the birthday wish.': 'Birthday wish ke liye zaroori hai.',
  'Email (optional)': 'Email (zaroori nahi)',
  'Address (optional)': 'Pata (zaroori nahi)',
  'Emergency contact (optional)': 'Emergency mein kisko call karein (zaroori nahi)',
  'Emergency number (optional)': 'Emergency number (zaroori nahi)',
  'Notes (optional)': 'Notes (zaroori nahi)',
  'Injuries, preferences, who referred them…': 'Chot, pasand, kisne bheja…',
  'Batch (optional)': 'Batch (zaroori nahi)',
  'The time they train. Next time, you can pick it with one tap.': 'Woh kis time aate hain. Agli baar aap ek tap mein chun sakte hain.',
  Batch: 'Batch',
  None: 'Koi nahi',
  '+ New batch': '+ Naya batch',
  'New batch name': 'Naye batch ka naam',
  'Up to {max} letters.': 'Zyada se zyada {max} letter.',
  '{name} already has this mobile number in Members.': 'Members mein {name} ke paas pehle se yeh mobile number hai.',
  'Could not save this member. Please try again.': 'Member save nahi hua. Phir se try karo.',
  'Type the member’s name.': 'Member ka naam daalo.',
  'This mobile number looks wrong. Check it and type it again.': 'Yeh mobile number galat lag raha hai. Check karke dobara daalo.',
  'Type their mobile number.': 'Unka mobile number daalo.',
  'That email address doesn’t look right.': 'Yeh email sahi nahi lag raha.',
  'Date of birth must be a real date.': 'Janam taarikh asli taarikh honi chahiye.',
  'Date of birth can’t be in the future.': 'Janam taarikh aage ki nahi ho sakti.',
  'Joining date must be a real date.': 'Joining ki taarikh asli taarikh honi chahiye.',

  // R-1207, lines 3, 4, 12
  'This emergency number looks wrong. Type a 10-digit mobile number, or a landline with its area code, like 011 2345 6789.':
    'Yeh emergency number galat lag raha hai. 10 digit ka mobile number daalein, ya area code ke saath landline number, jaise 011 2345 6789.',
  '{name} is back on your Members list. What you typed is still here.':
    '{name} ab aapki Members list mein wapas hai. Aapne jo type kiya hai, woh abhi bhi yahin hai.',
  '{name} is saved, but these details are not: {details}. Open {name}’s page, tap Edit, and add them there.':
    '{name} save ho gaya hai, lekin yeh details save nahi hui: {details}. {name} ka page kholein, Edit dabayein aur inhe wahan add karein.',
  'Their details stay as they are. New plans and payments in this file are still added.':
    'Unki details waisi hi rahengi. Is file ke naye plan aur payments phir bhi add honge.',
  'Plans added: {plans}. Receipts added: {receipts}.': 'Plan add hue: {plans}. Receipts add hui: {receipts}.',
  'Plans added: {plans}.': 'Plan add hue: {plans}.',
  'Everything in this file was here already.': 'Is file ka sab kuch yahan pehle se tha.',
  'No new plans or payments were added.': 'Koi naya plan ya payment add nahi hua.',
  '1 member has a different balance in this file. MettleUp keeps the balance it has now. To use the balance from this file, first undo the earlier import.':
    'Is file mein 1 member ka balance alag hai. MettleUp mein abhi jo balance hai, wahi rahega. Is file ka balance lene ke liye, pehle purana import undo karein.',
  '{n} members have a different balance in this file. MettleUp keeps the balance it has now. To use the balances from this file, first undo the earlier import.':
    'Is file mein {n} members ka balance alag hai. MettleUp mein abhi jo balance hai, wahi rahega. Is file ke balance lene ke liye, pehle purana import undo karein.',
  '1 member has a different balance in this file. MettleUp keeps the balance it has now. If the file is right, change this by hand on the member’s page.':
    'Is file mein 1 member ka balance alag hai. MettleUp mein abhi jo balance hai, wahi rahega. Agar file sahi hai, to ise member ke page par khud badlein.',
  '{n} members have a different balance in this file. MettleUp keeps the balance it has now. If the file is right, change these by hand on the member’s page.':
    'Is file mein {n} members ka balance alag hai. MettleUp mein abhi jo balance hai, wahi rahega. Agar file sahi hai, to inhe member ke page par khud badlein.',
  '{name} was archived and is back on your Members list, because this file has a new plan for them.':
    '{name} archived the. Is file mein unka naya plan hai, isliye woh aapki Members list mein wapas aa gaye hain.',
  '{n} archived members are back on your Members list, because this file has new plans for them: {names}.':
    '{n} archived members aapki Members list mein wapas aa gaye hain, kyunki is file mein unke naye plan hain: {names}.',

  // ── Plans ──────────────────────────────────────────────────────────────
  'What you sell, and for how much': 'Aap kya bechte hain, aur kitne mein',
  '+ Add plan': '+ Plan jodo',
  'No plans yet': 'Abhi koi plan nahi',
  'Add your own, or start from a typical Indian gym price list and edit the numbers.':
    'Apne plan daalo, ya ek aam Indian gym ki rate list se shuru karke daam badlo.',
  'Ask your gym owner to add the plans you sell.': 'Gym owner se bolo ki woh plans daal dein.',
  'Adding…': 'Jod rahe hain…',
  'Use a starter price list': 'Taiyaar rate list use karo',
  'Some plans may already be added. Check the list.': 'Kuch plan shayad pehle hi jud gaye hain. List check karo.',
  'Could not add the starter plans. Please try again.': 'Taiyaar plans nahi jud paaye. Phir se try karo.',
  'Not for sale': 'Bikri band',
  '+ {amount} joining fee': '+ {amount} joining fee',
  'No joining fee': 'Koi joining fee nahi',
  'Sold today, runs until': 'Aaj becha to is din tak chalega',
  Edit: 'Badlo',
  'Edit {name}': '{name} badlo',
  '1 day': '1 din',
  '{n} days': '{n} din',
  '12 months (1 year)': '12 mahine (1 saal)',
  '1 month': '1 mahina',
  '{n} months': '{n} mahine',
  'Give the plan a name.': 'Plan ka naam daalo.',
  'Duration must be a whole number between 1 and 120.': 'Kitne din ya mahine, yeh 1 se 120 ke beech poora number hona chahiye.',
  'The price looks wrong. Type it again.': 'Daam galat lag raha hai. Dobara daalo.',
  'The joining fee looks wrong. Type it again.': 'Joining fee galat lag rahi hai. Dobara daalo.',
  'PT sessions must be a whole number between 1 and {max}.': 'PT sessions 1 se {max} ke beech poora number hona chahiye.',
  'Could not save this plan. Please try again.': 'Plan save nahi hua. Phir se try karo.',
  'Add plan': 'Plan jodo',
  'Edit plan': 'Plan badlo',
  'Save plan': 'Plan save karo',
  'A new price is used only for new sales. Memberships already sold keep their old price.':
    'Naya daam sirf nayi bikri par lagega. Pehle bechi gayi memberships purane daam par hi rahengi.',
  'Plan name': 'Plan ka naam',
  Duration: 'Kitne din/mahine',
  Unit: 'Din ya mahine',
  Months: 'Mahine',
  Days: 'Din',
  'Price (₹)': 'Plan ka daam (₹)',
  'Joining fee (₹)': 'Joining fee (₹)',
  'Charged once, on a member’s first plan.': 'Member ke pehle plan par sirf ek baar lagti hai.',
  'No joining fee. Charged once, on a member’s first plan.': 'Joining fee nahi. Member ke pehle plan par sirf ek baar lagti hai.',
  'PT sessions': 'PT sessions',
  'How many sessions this plan includes.': 'Is plan mein kitne sessions hain.',
  'Trainer (optional)': 'Trainer (zaroori nahi)',
  'Description (optional)': 'Detail (zaroori nahi)',
  'For sale?': 'Bikri chalu hai?',
  'For sale': 'Bikri chalu',
  'Not for sale (hidden when selling)': 'Bikri band (bechte waqt nahi dikhega)',
  'PT plan': 'PT plan',
  'Personal training with a set number of sessions. Sold on top of their gym plan.':
    'Tay sessions wali personal training. Yeh gym plan ke upar alag se bikti hai.',

  // ── Diet plans: the ready-made plans (R-532, 14 Nov 2026) ───────────────
  'Start from a ready-made plan': 'Ready-made plan se shuru karo',
  'Veg or non-veg, for fat loss, muscle gain or keeping your weight': 'Veg ya non-veg, fat loss, muscle gain ya weight bana ke rakhne ke liye',
  'Start from a ready-made plan and change anything you like, or start empty.':
    'Ready-made plan se shuru karke jo chahein badlo, ya khaali plan se shuru karo.',
  'Each ready-made plan is for an adult of about 60 to 70 kg who trains 3 to 5 days a week. It uses everyday Indian food and is not medical advice.':
    'Har ready-made plan lagbhag 60 se 70 kg ke aise adult ke liye hai jo hafte mein 3 se 5 din training karte hain. Ismein roz ka Indian khana hai, aur yeh doctor ki salah nahi hai.',
  'Start from a ready-made plan, like “Fat loss veg · 1,600 kcal”, change what you like, and send it to members or to everyone on a membership plan.':
    'Ek ready-made plan se shuru karo, jaise “Fat loss veg · 1,600 kcal”, jo chahein badlo, aur members ko ya kisi membership plan ke sabhi members ko bhejo.',
  Veg: 'Veg',
  'Non-veg': 'Non-veg',
  'No eggs, meat or fish': 'Anda, meat ya fish nahi',
  'With eggs, chicken or fish': 'Anda, chicken ya fish ke saath',

  // ── Challenges: ready-made challenges (R-561 item 6, 15 Nov 2026). Words: owner checks at UAT. ────────
  'A challenge for {branch}’s members. Each branch has its own.': '{branch} ke members ke liye ek challenge. Har branch ka apna challenge hota hai.',
  'Ready-made challenges': 'Ready-made challenges',
  'These challenges are ready to use. Turn one on, and members see it with their progress under My gym in the MettleUp app. Only one challenge runs at a time, so members always have one clear goal.':
    'Yeh challenges use ke liye taiyaar hain. Kisi ek ko on karo, aur members ko woh MettleUp app mein My gym ke andar apni progress ke saath dikhega. Ek samay par ek hi challenge chalta hai, taaki members ka hamesha ek hi goal rahe.',
  'Only the owner can turn these challenges on or off.': 'Sirf owner in challenges ko on ya off kar sakte hain.',
  'You can also make your own challenge with your own name, goal and dates.': 'Aap apne naam, goal aur dates ke saath apna khud ka challenge bhi bana sakte hain.',
  'New challenge': 'Naya challenge',
  On: 'Chalu',
  'Turn on': 'On karo',
  'Turn on from {day}': '{day} se on karo',
  Change: 'Badlo',
  'Turn off': 'Off karo',
  'This challenge is off. Members do not see it.': 'Yeh challenge band hai. Members ise nahi dekhte.',
  'This challenge is on. It runs until {end}, and members see their progress under My gym in the MettleUp app.':
    'Yeh challenge chalu hai. Yeh {end} tak chalega, aur members MettleUp app mein My gym ke andar apni progress dekhte hain.',
  'This challenge is on. It starts on {start} and runs until {end}.': 'Yeh challenge chalu hai. Yeh {start} ko shuru hoga aur {end} tak chalega.',
  'Only one challenge runs at a time, so this one would start on {day}, after “{other}” ends.':
    'Ek samay par ek hi challenge chalta hai, isliye yeh {day} ko shuru hoga, “{other}” khatam hone ke baad.',
  'Another challenge takes up the next 60 days, so this one cannot be turned on yet.':
    'Agle 60 din mein doosra challenge chal raha hai, isliye yeh abhi on nahi ho sakta.',
  'Members log {goal} workouts in the MettleUp app within {days} days.': 'Members {days} din ke andar MettleUp app mein {goal} workouts log karte hain.',
  'Members log 1 workout in the MettleUp app within {days} days.': 'Members {days} din ke andar MettleUp app mein 1 workout log karte hain.',
  'Members check in at your gym on {goal} different days within {days} days.': 'Members {days} din ke andar {goal} alag-alag din aapke gym mein check in karte hain.',
  'Members check in at your gym once within {days} days.': 'Members {days} din ke andar ek baar aapke gym mein check in karte hain.',
  'Members lift {goal} kg in total within {days} days.': 'Members {days} din ke andar kul {goal} kg uthaate hain.',
  'There is no reward, but members still see their progress in the app.': 'Koi reward nahi hai, par members app mein apni progress phir bhi dekhte hain.',
  'Members see this challenge as “{title}”. Change the goal, the days or the reward, and then turn it on.':
    'Members is challenge ko “{title}” naam se dekhte hain. Goal, din ya reward badlo, aur phir ise on karo.',
  'Members see this challenge as “{title}”. You can change it until the day it starts.':
    'Members is challenge ko “{title}” naam se dekhte hain. Shuru hone ke din tak aap ise badal sakte hain.',
  'Turned on. Members see “{title}” in the MettleUp app within 10 minutes.': 'On ho gaya. Members 10 minute ke andar MettleUp app mein “{title}” dekhenge.',
  'Turned on. “{title}” starts on {day}.': 'On ho gaya. “{title}” {day} ko shuru hoga.',
  'Saved. “{title}” starts on {day}.': 'Save ho gaya. “{title}” {day} ko shuru hoga.',
  'Turned off. Members no longer see “{title}”.': 'Off ho gaya. Members ab “{title}” nahi dekhte.',
  'Turn off this challenge?': 'Yeh challenge off karna hai?',
  'Keep it on': 'Chalu rehne do',
  'Members who come to the gym often are the ones who stay. Turn this on to give them a goal, and to get them used to checking in every time.':
    'Jo members aksar gym aate hain, wahi tikte hain. Ise on karo taaki unhe ek goal mile, aur har baar check-in karne ki aadat pade.',
  'Members who log their workouts in the MettleUp app can see their own progress, so they keep coming back. Turn this on to get them used to logging every workout.':
    'Jo members MettleUp app mein apne workouts log karte hain, woh apni progress dekh sakte hain, isliye woh aate rehte hain. Ise on karo taaki unhe har workout log karne ki aadat pade.',
  'A small goal is easy to reach for new members and for members who are coming back after a break. It helps them build the habit in their first weeks.':
    'Chhota goal naye members aur break ke baad wapas aane wale members ke liye aasaan hai. Isse pehle hafton mein unki aadat banti hai.',
  'This goal is for your most regular members. It rewards the people who come to the gym on most days of the month.':
    'Yeh goal aapke sabse regular members ke liye hai. Isse un logon ko reward milta hai jo mahine ke zyada din gym aate hain.',
  'No challenge is running': 'Abhi koi challenge nahi chal raha',
  'Turn on a ready-made challenge above, or make your own with “New challenge”.': 'Upar se koi ready-made challenge on karo, ya “Naya challenge” se apna challenge banao.',
  'The owner has not started one.': 'Owner ne abhi koi challenge shuru nahi kiya hai.',
  // The challenge form (New challenge, Change, and a ready-made card's Change).
  'Change the challenge': 'Challenge badlo',
  'Start challenge': 'Challenge shuru karo',
  'Not now': 'Abhi nahi',
  'Members see this name. At most 60 letters.': 'Members yeh naam dekhte hain. Zyada se zyada 60 akshar.',
  'November challenge': 'November challenge',
  'What counts': 'Kya ginega',
  Workouts: 'Workouts',
  'Kg lifted': 'Kitne kg uthaye',
  'Goal (number of workouts)': 'Goal (kitne workouts)',
  'Goal (kg lifted in total)': 'Goal (kul kitne kg)',
  'Goal (number of days with a visit)': 'Goal (kitne din gym aana hai)',
  'The app counts up to 3 workouts a day for each member.': 'App har member ke ek din mein 3 workouts tak ginta hai.',
  'Total kg that each member lifts on the days of the challenge, from the workouts saved in the app. From app version 0.88.0, pull-ups and dips count only the added weight. For these two, older versions also count body weight.':
    'In dino mein member kul kitne kg uthata hai, app se gina jaata hai. App version 0.88.0 se pull-ups aur dips mein sirf joda hua weight ginta hai. In dono mein purane versions body weight bhi ginte hain.',
  'A member counts once a day, however they check in.': 'Har tarah ka check-in ginta hai, par ek member ka din mein ek hi visit.',
  'First day': 'Pehla din',
  'Today or a later day, up to 60 days from today.': 'Aaj ya baad ka koi din, aaj se 60 din tak.',
  'How many days': 'Kitne din',
  'From 7 to 31 days.': '7 se 31 din tak.',
  'It runs from {start} to {end}.': 'Yeh {start} se {end} tak chalega.',

  // ── Challenges: the running challenge, winners, past challenges and the leaderboard (R-561, 15 Nov 2026). ──
  'Give the challenge a name, like “November challenge”.': 'Challenge ko ek naam do, jaise “November challenge”.',
  'The name can be at most {n} letters.': 'Naam zyada se zyada {n} akshar ka ho sakta hai.',
  'Type the goal as a number above 0.': 'Goal 0 se bada number likho.',
  'The workouts goal must be a whole number from 1 to {max} (the app counts up to 3 workouts a day).':
    'Workouts ka goal 1 se {max} tak ka poora number hona chahiye (app ek din mein 3 workouts tak ginta hai).',
  'The kg goal can be at most {max}.': 'Kg ka goal zyada se zyada {max} ho sakta hai.',
  'The visits goal must be a whole number from 1 to {max}, because a member counts once a day.':
    'Visits ka goal 1 se {max} tak ka poora number hona chahiye, kyunki har member din mein ek hi baar ginta hai.',
  'Pick the day it starts.': 'Shuru hone ka din chuno.',
  'It can start today or later, not on a day that has passed.': 'Yeh aaj ya baad mein shuru ho sakta hai, beete hue din par nahi.',
  'It can start at most {n} days from today.': 'Yeh aaj se zyada se zyada {n} din baad shuru ho sakta hai.',
  'It must run from {min} to {max} days.': 'Yeh {min} se {max} din tak chalna chahiye.',
  'Free days must be a whole number from 0 to {max}.': 'Free din 0 se {max} tak ka poora number hone chahiye.',
  'The visits goal cannot be more than the number of days the challenge runs.': 'Visits ka goal challenge ke dinon se zyada nahi ho sakta.',
  'No free days': 'Koi free din nahi',
  '1 free day': '1 free din',
  '{n} free days': '{n} free din',
  '{start} to {end}': '{start} se {end} tak',
  'Lift {kg}': '{kg} uthao',
  'Check in on 1 day': '1 din check in karo',
  'Check in on {n} days': '{n} din check in karo',
  'Log 1 workout': '1 workout log karo',
  'Log {n} workouts': '{n} workouts log karo',
  '{goal} to win {prize}': '{goal} aur {prize} jeeto',
  'Finished {day}': '{day} ko khatam hua',
  'Last day today': 'Aaj aakhri din hai',
  '1 day left': '1 din baaki',
  '{n} days left': '{n} din baaki',
  'Starts today': 'Aaj shuru hoga',
  'Starts tomorrow': 'Kal shuru hoga',
  'Starts in {n} days': '{n} din mein shuru hoga',
  'Running now': 'Abhi chal raha hai',
  'Not started': 'Shuru nahi hua',
  Finished: 'Khatam hua',
  'No visits counted yet. A member needs the MettleUp app, with the same number as in your Members list.': 'Abhi tak koi visit nahi gini gayi. Member ke paas MettleUp app hona chahiye, usi number ke saath jo aapki Members list mein hai.',
  'No member has logged a workout in these days yet.': 'In dinon mein kisi member ne abhi tak workout log nahi kiya hai.',
  'Nobody has reached the goal yet. 1 member took part.': 'Abhi tak koi goal tak nahi pahuncha. 1 member ne hissa liya.',
  'Nobody has reached the goal yet. {n} members took part.': 'Abhi tak koi goal tak nahi pahuncha. {n} members ne hissa liya.',
  '{n} of 1 member reached the goal.': '1 member mein se {n} goal tak pahuncha.',
  '{n} of {total} members reached the goal.': '{total} members mein se {n} goal tak pahunche.',
  Skipped: 'Skip kiya',
  'Won {prize}. Waiting for the owner.': '{prize} jeete. Owner ka intezaar hai.',
  '{prize} added. Plan now ends {day}.': '{prize} jud gaye. Plan ab {day} ko khatam hoga.',
  '{prize} added.': '{prize} jud gaye.',
  '{prize} not added yet. They will be added soon.': '{prize} abhi nahi jude. Jaldi jud jayenge.',
  'Left the gym. No free days added.': 'Gym chhod diya. Koi free din nahi jude.',
  'Give by hand: {prize}. Not matched to a member on your list.': 'Haath se do: {prize}. Aapki list ke kisi member se match nahi hua.',
  'Give by hand: {prize}. No active membership.': 'Haath se do: {prize}. Koi active membership nahi hai.',
  'Give {prize}': '{prize} do',
  'Give all {n} their free days': 'Sabhi {n} ko unke free din do',
  'Skipped. {name} gets no free days.': 'Skip kiya. {name} ko koi free din nahi milenge.',
  '{prize} added for {name}. Plan now ends {day}.': '{name} ke liye {prize} jud gaye. Plan ab {day} ko khatam hoga.',
  '{prize} added for {name}.': '{name} ke liye {prize} jud gaye.',
  '{prize} for {name} will be added soon.': '{name} ke {prize} jaldi jud jayenge.',
  '{name}: give the {prize} by hand (see their line).': '{name}: {prize} haath se do (unki line dekho).',
  '{n} reached the goal': '{n} goal tak pahunche',
  '{n} waiting for the owner': '{n} owner ke intezaar mein',
  '{n} waiting for you': '{n} aapke intezaar mein',
  'Or wait until this member renews. Then you can give {prize} here with one tap.': 'Ya is member ke renew karne tak ruko. Phir aap yahan ek tap se {prize} de sakte hain.',
  'Give {prize} to all {n} winners? You cannot undo this here.': 'Sabhi {n} winners ko {prize} de dein? Aap ise yahan wapas nahi le sakte.',
  'Skip {name}? This member gets no free days for this challenge, and you cannot change it here later.':
    '{name} ko skip karein? Is member ko is challenge ke free din nahi milenge, aur aap ise yahan baad mein badal nahi sakte.',
  'The last day is {day}.': 'Aakhri din {day} hai.',
  '{n} to give by hand': '{n} ko haath se dena hai',
  'To give the {prize}: open the member and tap Freeze / extra days.': '{prize} dene ke liye: member kholo aur Freeze / extra days dabao.',
  'The owner gives the {prize} (the member’s page, Freeze / extra days). Share this list with them.':
    'Owner {prize} dete hain (member ka page, Freeze / extra days). Yeh list unke saath share karo.',
  'When it ends, tap “{give}” here for each winner. Then the days go on their plan, and they get a message in the app.':
    'Challenge khatam hone par yahan har winner ke liye “{give}” dabao. Phir din unke plan mein jud jaate hain, aur unhe app mein message milta hai.',
  'When it ends, the owner gives each winner the {prize} here.': 'Challenge khatam hone par owner yahan har winner ko {prize} dete hain.',
  'Check each winner, then tap {give} or {skip}. The days go on their plan, and they get a message in the app.':
    'Har winner ko check karo, phir {give} ya {skip} dabao. Din unke plan mein jud jaate hain, aur unhe app mein message milta hai.',
  Skip: 'Skip karo',
  'The owner gives each winner the {prize} here. Ask them to look at this list.': 'Owner yahan har winner ko {prize} dete hain. Unse yeh list dekhne ko kaho.',
  'For each member marked “Give by hand”: open the member and tap Freeze / extra days. Then come back and tap “Mark as given”. They got a message to ask at the front desk.':
    'Jin members par “Haath se do” likha hai: member kholo aur Freeze / extra days dabao. Phir yahan aakar “De diya, mark karein” dabao. Unhe front desk par poochhne ka message mila hai.',
  'For each member marked “Give by hand”, the owner adds the days (the member’s page, Freeze / extra days). They got a message to ask at the front desk.':
    'Jin members par “Haath se do” likha hai, unke din owner jodte hain (member ka page, Freeze / extra days). Unhe front desk par poochhne ka message mila hai.',
  'The free days will be added soon. Each winner will get a message in the app.': 'Free din jaldi jud jayenge. Har winner ko app mein message milega.',
  'The free days are on each winner’s plan. Each winner got a message in the app.':
    'Free din har winner ke plan mein jud gaye hain. Har winner ko app mein message mila.',
  'No free days were given.': 'Koi free din nahi diye gaye.',
  'Nobody has reached the goal yet.': 'Abhi tak koi goal tak nahi pahuncha.',
  'Reached the goal ({n}):': 'Goal tak pahunche ({n}):',
  'Only the owner can do this.': 'Yeh sirf owner kar sakte hain.',
  'This is no longer there. The list is up to date now.': 'Yeh ab yahan nahi hai. List ab taaza hai.',
  'Another challenge already uses some of these days. Pick days that are free, or cancel the other challenge first.':
    'In mein se kuch din doosra challenge pehle se le raha hai. Khaali din chuno, ya pehle doosra challenge cancel karo.',
  // ── F673 (31 Dec 2026): right free days, a start in the past, replace a running challenge. ──
  'Nobody can reach this goal: {days} days with 3 workouts a day make {max}. Type a smaller goal or more days.':
    'Is goal tak koi nahi pahunch sakta: {days} din mein, 3 workouts har din, kul {max} hote hain. Chhota goal ya zyada din likho.',
  'The first day can be at most {n} days ago.': 'Pehla din zyada se zyada {n} din pehle ka ho sakta hai.',
  'The last day has passed already. Pick a later first day or more days.': 'Aakhri din beet chuka hai. Baad ka pehla din chuno, ya zyada din likho.',
  '{what} on 1 day': '1 din mein {what}',
  '{what} on {n} days': '{n} alag din mein {what}',
  'This challenge has ended. The final list of winners is ready at 12 noon today. Visits that reach MettleUp before then still count.':
    'Yeh challenge khatam ho gaya hai. Winners ki final list aaj dopahar 12 baje taiyaar hogi. Jo visits usse pehle MettleUp tak pahunchti hain, woh bhi gini jaati hain.',
  'This challenge has ended. The final list of winners is ready at 12 noon today. Workouts that reach MettleUp before then still count.':
    'Yeh challenge khatam ho gaya hai. Winners ki final list aaj dopahar 12 baje taiyaar hogi. Jo workouts usse pehle MettleUp tak pahunchte hain, woh bhi gine jaate hain.',
  'This is the same person as another winner, on a second phone. That person got the free days already.':
    'Yeh wahi winner hai, doosre phone par. Unhe free din pehle hi mil chuke hain.',
  'This member comes with a pass, so there are no free days to give. If they buy a membership, you can give the free days here.':
    'Yeh member pass se aate hain, isliye dene ke liye koi free din nahi hain. Agar woh membership lete hain, to aap yahan free din de sakte hain.',
  'This member comes with a pass, so there are no free days to give.': 'Yeh member pass se aate hain, isliye dene ke liye koi free din nahi hain.',
  'This member can get the {prize} now. Tap Give.': 'Is member ko ab {prize} mil sakte hain. Neeche “free din do” wala button dabao.',
  '{name}: this person got the free days already. Nothing was added.': '{name}: inhe free din pehle hi mil chuke hain. Kuch nahi joda gaya.',
  '{name} comes with a pass. No free days were added.': '{name} pass se aate hain. Koi free din nahi jode gaye.',
  'Tap Give. Do not add the days on the member’s page too.': '“free din do” wala button dabao. Member ke page par yeh din dobara mat jodo.',
  'The free days are on the plan of each winner whose line says “added”. They got a message in the app.':
    'Jis winner ki line mein “jud gaye” likha hai, uske plan mein free din jud gaye hain. Unhe app mein message mila.',
  'Members whose days were given by hand got no message.': 'Jin members ko din haath se diye gaye, unhe koi message nahi mila.',
  'Your challenges changed on another device. Look again and save.': 'Aapke challenges kisi doosre device par badal gaye hain. Phir se dekho aur save karo.',
  'Not saved. Check each box and try again. A challenge that has started can only be cancelled or replaced.':
    'Save nahi hua. Har box check karo aur phir try karo. Shuru ho chuka challenge sirf cancel ya replace ho sakta hai.',
  'Each member with a gym membership who reaches the goal gets {days} ({words}) free days. Is that right?':
    'Goal tak pahunchne wale har membership wale member ko {days} ({words}) free din milenge. Kya yeh sahi hai?',
  'Your workout offer gives free days too. One member could win both and get free days two times. Start the challenge too?':
    'Aapka workout offer bhi free din deta hai. Ek member dono jeet sakta hai aur use do baar free din mil sakte hain. Kya phir bhi challenge shuru karna hai?',
  'The challenge “{title}” gives free days too. One member could win both and get free days two times. Start the offer too?':
    'Challenge “{title}” bhi free din deta hai. Ek member dono jeet sakta hai aur use do baar free din mil sakte hain. Kya phir bhi offer shuru karna hai?',
  '“{title}” ran until {day}. Pick a first day after that.': '“{title}” {day} tak chala tha. Uske baad ka pehla din chuno.',
  'To replace the running challenge, pick today or an earlier day.':
    'Chalu challenge ko replace karne ke liye aaj ya usse pehle ka din chuno.',
  'Visits since {day} count, also those from before you made this challenge.': '{day} se saari visits gini jaati hain, is challenge ko banane se pehle ki bhi.',
  'Workouts since {day} count, also those from before you made this challenge.':
    '{day} se saare workouts gine jaate hain, is challenge ko banane se pehle ke bhi.',
  '“{old}” ends when you save.': 'Save karte hi “{old}” khatam ho jayega.',
  'Nobody takes part in it yet.': 'Abhi tak koi ismein hissa nahi le raha.',
  '1 member takes part in it.': '1 member ismein hissa le raha hai.',
  '{n} members take part in it.': '{n} members ismein hissa le rahe hain.',
  '1 member already reached the goal of “{old}”. That member will not get its {prize}.':
    '1 member “{old}” ke goal tak pahunch chuka hai. Us member ko iske {prize} nahi milenge.',
  '{n} members already reached the goal of “{old}”. They will not get its {prize}.': '{n} members “{old}” ke goal tak pahunch chuke hain. Unhe iske {prize} nahi milenge.',
  '1 of these members has already reached the new goal too.': 'In members mein se 1 naye goal tak bhi pahunch chuka hai.',
  '{n} of these members have already reached the new goal too.': 'In members mein se {n} naye goal tak bhi pahunch chuke hain.',
  'In the new challenge, visits since {day} count.': 'Naye challenge mein {day} se saari visits gini jaati hain.',
  'In the new challenge, workouts since {day} count.': 'Naye challenge mein {day} se saare workouts gine jaate hain.',
  'Visits before {day} do not count in the new challenge.': '{day} se pehle ki visits naye challenge mein nahi gini jaati.',
  'Workouts before {day} do not count in the new challenge.': '{day} se pehle ke workouts naye challenge mein nahi gine jaate.',
  '“{title}” ({days}) is on some of the same days.': '“{title}” ({days}) bhi inmein se kuch dino par hai.',
  'Move the later challenge: {days}': 'Baad wala challenge aage badhao: {days}',
  'Cancel the later challenge': 'Baad wala challenge cancel karo',
  'Move the later challenges': 'Baad wale challenges aage badhao',
  'Members see the result of a challenge in the app for 7 days. So the next one starts after that.':
    'Members ko challenge ka result app mein 7 din dikhta hai. Isliye agla challenge uske baad shuru hoga.',
  'Cancel the later challenges': 'Baad wale challenges cancel karo',
  '“{title}” now runs {days}.': '“{title}” ab {days} chalega.',
  '“{title}” is on. “{old}” has ended.': '“{title}” chalu hai. “{old}” khatam ho gaya.',
  '“{title}” is cancelled.': '“{title}” cancel ho gaya.',
  'Every member with a gym membership who reaches the goal wins {n} free days. You check each winner before the days are added.':
    'Gym membership wala har member jo goal tak pahunchta hai, {n} free din jeetta hai. Din jodne se pehle aap har winner ko check karte hain.',
  'Every member with a gym membership who reaches the goal wins 1 free day. You check each winner before the days are added.':
    'Gym membership wala har member jo goal tak pahunchta hai, 1 free din jeetta hai. Din jodne se pehle aap har winner ko check karte hain.',
  'Members will no longer see “{title}”, and nobody gets the reward for it. You can start it again later.':
    'Members ab “{title}” nahi dekhenge, aur kisi ko iska reward nahi milega. Aap ise baad mein phir se shuru kar sakte hain.',
  'A challenge for your members. Set a goal, and see who reaches it.':
    'Aapke members ke liye ek challenge. Goal set karo, aur dekho kaun wahan tak pahunchta hai.',
  'Check the winners': 'Winners ko check karo',
  'Start one to give members a goal for the month. Members who reach it win free days on their membership.':
    'Members ko mahine ka goal dene ke liye ek challenge shuru karo. Goal tak pahunchne wale members apni membership par free din jeette hain.',
  '1 winner is done.': '1 winner check ho gaya.',
  '{n} winners are done.': '{n} winners check ho gaye.',
  '1 more got free days by hand before, so nothing was added for that member. Tap Give on that line to decide.':
    '1 aur winner ko pehle haath se free din mile the, isliye unke liye kuch nahi joda gaya. Faisla karne ke liye unki line par “free din do” wala button dabao.',
  '{m} more got free days by hand before, so nothing was added for them. Tap Give on their line to decide.':
    '{m} aur winners ko pehle haath se free din mile the, isliye unke liye kuch nahi joda gaya. Faisla karne ke liye unki line par “free din do” wala button dabao.',
  'Was this the reward?': 'Kya yahi reward tha?',
  'No, give {days}': 'Nahi, {days} de do',
  '{name} got {days} by hand on {day} ({reason}).': '{name} ko {day} ko haath se {days} mile ({reason}).',
  'If this was the reward for “{title}”, no more days are needed. If it was for something else, tap “No”.':
    'Agar yahi “{title}” ka reward tha, to aur din dene ki zaroorat nahi hai. Agar yeh kisi aur wajah se tha, to “Nahi” dabao.',
  'Ended': 'Khatam hua',
  'Replace this challenge': 'Yeh challenge replace karo',
  'The app counts up to 3 workouts a day for each member, so {days} days can reach {max} at most.':
    'App har member ke ek din mein 3 workouts tak ginta hai, isliye {days} din mein zyada se zyada {max} ho sakte hain.',
  'Replace the running challenge': 'Chalu challenge ko replace karo',
  'Replace challenge': 'Challenge replace karo',
  'Replace “{title}” instead': '“{title}” ko replace karo',
  'Pick a day from {n} days ago to 60 days from today.': '{n} din pehle se lekar aaj se 60 din baad tak ka koi din chuno.',
  'Free days for each member who reaches the goal': 'Goal tak pahunchne wale har member ko free din',
  'From 0 to {max}. You check each winner before the days are added.': '0 se {max} tak. Din jodne se pehle aap har winner ko check karte hain.',
  'Pass members (Fitpass, Cult) take part, but get no free days.': 'Pass wale members (Fitpass, Cult) hissa lete hain, par unhe free din nahi milte.',
  'The later challenge': 'Baad wala challenge',
  'Fill in the boxes above to see your challenge in words.': 'Upar ke box bharo, phir aapka challenge shabdon mein dikhega.',
  '1 challenge winner to check': '1 challenge winner ko check karna hai',
  '{n} challenge winners to check': '{n} challenge winners ko check karna hai',
  'Challenges need your gym online': 'Challenges ke liye aapka gym online hona chahiye',
  'Members’ phones read the challenge from your gym’s server. Put your gym online first (Settings → Sign-in & data).':
    'Members ke phone challenge aapke gym ke server se padhte hain. Pehle apna gym online karo (Settings → Sign-in aur data).',
  'Challenges are not switched on for your gym yet': 'Aapke gym ke liye challenges abhi chalu nahi hain',
  'They will appear here once your gym’s server has them.': 'Aapke gym ke server par aate hi yeh yahan dikhenge.',
  'Challenge cancelled. Members no longer see it.': 'Challenge cancel ho gaya. Members ab ise nahi dekhte.',
  'Only the owner can start, change or cancel a challenge. You can see who has reached the goal.':
    'Sirf owner challenge shuru kar sakte hain, badal sakte hain ya cancel kar sakte hain. Aap dekh sakte hain ki goal tak kaun pahuncha.',
  'Past challenges': 'Pichhle challenges',
  'Challenge saved. Members see it in the MettleUp app within 10 minutes.': 'Challenge save ho gaya. Members 10 minute ke andar ise MettleUp app mein dekhenge.',
  'Cancel this challenge?': 'Yeh challenge cancel karna hai?',
  'Keep it': 'Rehne do',
  'Cancel challenge': 'Challenge cancel karo',
  '“{title}” will disappear from members’ phones. Nobody gets free days for it. This cannot be undone, but you can start a new one.':
    '“{title}” members ke phone se hat jayega. Iske liye kisi ko free din nahi milenge. Yeh wapas nahi hoga, par aap naya challenge shuru kar sakte hain.',
  'Done for {n} winners. Each line says what happened.': '{n} winners ke liye ho gaya. Har line batati hai kya hua.',
  'List copied. You can paste it into WhatsApp.': 'List copy ho gayi. Aap ise WhatsApp mein paste kar sakte hain.',
  'Could not copy. Select the names and copy them by hand.': 'Copy nahi ho payi. Naam select karke haath se copy karo.',
  'Members who reached the goal of {title}': '{title} ke goal tak pahunchne wale members',
  'Copy this list': 'Yeh list copy karo',
  'Open Members': 'Members kholo',
  '{name} is hidden from the leaderboard.': '{name} ab leaderboard par nahi dikhte.',
  '{name} is on the leaderboard again.': '{name} phir se leaderboard par hain.',
  'Leaderboard · last 30 days': 'Leaderboard · pichhle 30 din',
  'No member has logged a workout in the last 30 days yet.': 'Pichhle 30 din mein kisi member ne abhi tak workout log nahi kiya hai.',
  '{n} of your members trained in the last 30 days.': 'Aapke {n} members ne pichhle 30 din mein training ki.',
  'Rank by': 'Kis hisaab se rank',
  'No kg to show yet. Totals appear after members save a workout with weights in the MettleUp app.':
    'Abhi dikhane ke liye koi kg nahi hai. Members ke MettleUp app mein weight wala workout save karne ke baad total dikhte hain.',
  'Nobody to show yet. Totals appear after members train and open the MettleUp app.':
    'Abhi dikhane ke liye koi nahi hai. Members ke training karne aur MettleUp app kholne ke baad total dikhte hain.',
  'Top {n} by {what}': '{what} ke hisaab se top {n}',
  'Hidden from members': 'Members se chhupaye gaye',
  'Hidden from the leaderboard': 'Leaderboard se chhupaye gaye',
  'Show {name} on the leaderboard again': '{name} ko phir se leaderboard par dikhao',
  'Show again': 'Phir se dikhao',
  Hidden: 'Chhupa hai',
  'Hide {name} from the leaderboard': '{name} ko leaderboard se chhupao',
  'Hide from the leaderboard': 'Leaderboard se chhupao',
  'Counted from each member’s phone. Check a surprising number with the member before giving free days.':
    'Har member ke phone se gina gaya. Free din dene se pehle koi ajeeb number member se check karo.',
  'Counted from your visit register: one visit a day, however the member checked in. A member needs the MettleUp app, with the same number as in your Members list. Check a surprising number with the member before giving free days.':
    'Aapke visit register se gina gaya: har tarah ka check-in, par din mein ek hi visit. Member ke paas MettleUp app hona chahiye, usi number ke saath jo aapki Members list mein hai. Free din dene se pehle koi ajeeb number member se check karo.',
  'Members see the challenge on the Gym tab of the MettleUp app, with how far they have got. It can take up to 10 minutes to show up.':
    'Members MettleUp app ke Gym tab par challenge aur apni progress dekhte hain. Dikhne mein 10 minute tak lag sakte hain.',
  'This list is for you and shows all members. In the app, only members who share their workouts see a ranking, and it shows only those who share. The ranking leaves out members you hide here. Members with an older app still see the old list.':
    'Yeh list aapke liye hai aur sabhi members dikhati hai. App mein ranking sirf woh members dekhte hain jo apne workouts share karte hain, aur usmein sirf share karne wale dikhte hain. Jinhe aap yahan chhupate hain, woh usmein nahi dikhte. Purane app wale members ko abhi bhi purani list dikhti hai.',
  // ── Invite ─────────────────────────────────────────────────────────────
  'Send your gym’s link on WhatsApp, or put a QR poster at the front desk.': 'Apne gym ka link WhatsApp par bhejo, ya front desk par QR poster lagao.',
  'Back to Settings': 'Settings par wapas',
  'Turn on the member app first': 'Pehle member app chalu karo',
  'Your gym’s link': 'Aapke gym ka link',
  'A member taps it on their phone. The MettleUp app opens on “Join {gym}”. One more tap and they are in. No app yet: on Android the link gets it from Google Play, and your gym opens by itself after install. On an iPhone the link opens TestFlight, Apple’s free app for apps that are not in the App Store yet. They install MettleUp there, then tap your link again. Gym not showing in their app? Give them code {code}.':
    'Member apne phone par ise tap kare. MettleUp app “Join {gym}” par khulegi. Ek aur tap aur woh jud jayenge. App nahi hai: Android par link Google Play se app dilata hai, aur install ke baad aapka gym apne aap khulta hai. iPhone par link TestFlight kholta hai. Yeh Apple ki free app hai, un apps ke liye jo abhi App Store mein nahi hain. Member wahan MettleUp install kare, phir aapke link par dobara tap kare. App mein gym nahi dikh raha? Unhe code {code} dein.',
  'Send on WhatsApp': 'WhatsApp par bhejo',
  'Message copied.': 'Message copy ho gaya.',
  'Copy message': 'Message copy karo',
  'The message members get': 'Members ko yeh message milega',
  'To invite one member, open them in Members and tap “Share app link”.': 'Ek member ko bulane ke liye, Members mein unhe kholo aur “Share app link” dabao.',
  'Front-desk QR poster': 'Front desk ka QR poster',
  'Print poster': 'Poster print karo',
  'Poster saved as a picture.': 'Poster photo ki tarah save ho gaya.',
  'Could not make the picture. Try Print poster.': 'Photo nahi ban paayi. Poster print karke dekho.',
  // R-513 Join online: the "Become a member" link and poster, and Today's "Joined online".
  // R-563: the gym's ONE link, on a phone or a computer.
  'Your gym’s join link': 'Aapke gym ka join link',
  'Your gym’s web page': 'Aapke gym ka web page',
  'People pick a plan on a phone or a computer and send it to you. They pay at the desk.':
    'Log phone ya computer par plan chunte hain aur aapko bhejte hain. Paise woh desk par dete hain.',
  'People see your fees, timings and photos on a phone or a computer, and ask to join. They pay at the desk.':
    'Log phone ya computer par aapki fees, timings aur photos dekhte hain, aur join karne ke liye poochte hain. Paise woh desk par dete hain.',
  'People can open this link on a phone or a computer to ask to join your gym. They pick a plan, verify their phone number with WhatsApp and send the request to you. They pay at the desk, and you make them a member on Today.':
    'Log yeh link phone ya computer par kholkar aapke gym mein join karne ke liye pooch sakte hain. Woh plan chunte hain, WhatsApp se apna phone number verify karte hain aur request aapko bhejte hain. Paise woh desk par dete hain, aur aap Today par unhe member banate hain.',
  'This is your gym’s one link. People can open it on a phone or a computer, see your fees, timings and photos, and tap “Become a member” to ask to join. They pay at the desk, and you make them a member on Today.':
    'Yeh aapke gym ka ek hi link hai. Log ise phone ya computer par kholkar aapki fees, timings aur photos dekh sakte hain, aur join karne ke liye “Become a member” dabate hain. Paise woh desk par dete hain, aur aap Today par unhe member banate hain.',
  'People pick a plan on a phone or a computer and send it to you. They pay online or at the desk.':
    'Log phone ya computer par plan chunte hain aur aapko bhejte hain. Paise woh online ya desk par dete hain.',
  'People see your fees, timings and photos on a phone or a computer, and ask to join. They pay online or at the desk.':
    'Log phone ya computer par aapki fees, timings aur photos dekhte hain, aur join karne ke liye poochte hain. Paise woh online ya desk par dete hain.',
  'People can open this link on a phone or a computer to ask to join your gym. They pick a plan, verify their phone number with WhatsApp and send the request to you. They pay online or at the desk, and you make them a member on Today.':
    'Log yeh link phone ya computer par kholkar aapke gym mein join karne ke liye pooch sakte hain. Woh plan chunte hain, WhatsApp se apna phone number verify karte hain aur request aapko bhejte hain. Paise woh online ya desk par dete hain, aur aap Today par unhe member banate hain.',
  'This is your gym’s one link. People can open it on a phone or a computer, see your fees, timings and photos, and tap “Become a member” to ask to join. They pay online or at the desk, and you make them a member on Today.':
    'Yeh aapke gym ka ek hi link hai. Log ise phone ya computer par kholkar aapki fees, timings aur photos dekh sakte hain, aur join karne ke liye “Become a member” dabate hain. Paise woh online ya desk par dete hain, aur aap Today par unhe member banate hain.',
  'Put this link on your gym’s Google Maps listing. In Google Business Profile, open Edit profile and paste it as your website.':
    'Yeh link apne gym ki Google Maps listing par daalo. Google Business Profile mein Edit profile kholo aur ise website ki jagah paste karo.',
  'Make your free gym web page, and this card will share it instead. It shows your fees, timings and photos, and its “Become a member” button opens this same join form.':
    'Apna free gym web page banao, phir yeh card wahi page bhejega. Usmein aapki fees, timings aur photos dikhte hain, aur uska “Become a member” button yahi join form kholta hai.',
  'Make your web page': 'Apna web page banao',
  'Send join link on WhatsApp': 'Join link WhatsApp par bhejo',
  'Send your page on WhatsApp': 'Apna page WhatsApp par bhejo',
  'Copy join link': 'Join link copy karo',
  'Copy page link': 'Page link copy karo',
  'Download join poster': 'Join poster download karo',
  'Could not make the picture. Try again.': 'Photo nahi ban paayi. Phir try karo.',
  'Joined online': 'Online join kiya',
  'They filled your "Become a member" page. Approve the ones who paid online. Make the others members when they come in and pay.':
    'Inhone aapka "Become a member" page bhara hai. Jinhone online pay kiya, unhe Approve karo. Baaki log aakar pay karein, tab unhe member banao.',
  // R-555: the same card while join payments are held (nobody pays on the join page).
  'They filled your "Become a member" page. Make them members when they come in and pay.':
    'Inhone aapka "Become a member" page bhara hai. Jab woh aakar pay karein, tab unhe member banao.',
  '{plan} · starts {date}': '{plan} · {date} se shuru',
  '{total} paid': '{total} pay ho gaya',
  '{total} to pay at the desk · Not paid yet': 'Desk par {total} dene hain · Abhi pay nahi kiya',
  'Make {name} a member': '{name} ko member banao',
  'Make member': 'Member banao',
  // R-1082 (change 1b): Today's "Members not on your list" (a member asked the desk from the app). Design "Words".
  'Members not on your list': 'Aapki list mein nahi hain',
  'Says they are a member': 'Kehte hain ki member hain',
  'Asked {time}': 'Poocha: {time}',
  'Add as member': 'Member banao',
  'Open record': 'Record kholo',
  'Update number on this record': 'Is record ka number badlo',
  'Close as not a member': 'Member nahi hai, band karo',
  'Change number': 'Number badlo',
  'Keep old number': 'Purana number rakho',
  'Close request': 'Request band karo',
  '{plan} until {date}': '{plan}, {date} tak',
  '{plan} ended {date}': '{plan}, {date} ko khatam',
  'Their number is on an old record: {name} · {plan}. Sell a plan to let them in.':
    'Inka number ek purane record par hai: {name} · {plan}. Andar aane dene ke liye plan becho.',
  'You already have {name} with number {number} ({plan}, member since {date}).':
    'Aapke paas pehle se {name} hain, number {number} ke saath ({plan}, {date} se member).',
  'This record is used in the app on another phone.': 'Yeh record doosre phone par app mein use ho raha hai.',
  "Change {name}'s number from {old} to {new}? They can then use the app as your member. We keep {old} in their notes.":
    '{name} ka number {old} se {new} karna hai? Phir woh aapke member ki tarah app use kar payenge. {old} unke notes mein rahega.',
  'Close this request? We will tell {first} that you could not find their membership.':
    'Yeh request band karni hai? Hum {first} ko batayenge ki aapko unki membership nahi mili.',
  'Someone else already handled this request.': 'Kisi aur ne yeh request pehle hi dekh li hai.',
  'You are offline. These buttons work when you are back online.': 'Aap offline hain. Online aane par yeh buttons chalenge.',
  'We could not save your change. Please try again.': 'Aapka badlav save nahi hua. Phir try karo.',
  'Your last change was saved just now (the internet came back). Check the screen before doing it again.':
    'Aapka pichhla badlav abhi save hua (internet wapas aa gaya). Dobara karne se pehle screen dekho.',
  'This plan was changed a moment ago. Open the member’s page and look at its last day before you add days.':
    'Yeh plan abhi-abhi badla gaya hai. Din jodne se pehle member ka page kholein aur uska aakhri din dekhein.',
  // R-1189: what the desk's answer did (logic/deskAsk.ts), and the next person after a save (logic/nextRequest.ts).
  '{first} can now use the app as your member. We changed the number on the record.':
    '{first} ab aapke member ki tarah app use kar sakte hain. Humne record ka number badal diya hai.',
  "You closed {first}'s request. They see it in their MettleUp app.":
    'Aapne {first} ki request band kar di hai. Unhe yeh apni MettleUp app mein dikhega.',
  'You closed this request. They see it in their MettleUp app.': 'Aapne yeh request band kar di hai. Unhe yeh apni MettleUp app mein dikhega.',
  'Next request: {first}': 'Agli request: {first}',
  'Next request: {first} ({n} asked today)': 'Agli request: {first} (aaj ki {n})',
  'Next request': 'Agli request',
  // R-528: paid on the join page.
  '{total} paid online': '{total} online pay ho gaya',
  // Payment sweep (R-542): a test payment is never money; a paid amount that is not the plan's is asked first.
  '{total} paid in test mode · No real money came in · Collect it at the desk': '{total} test mode mein pay hua · Asli paise nahi aaye · Desk par lo',
  '{paid} paid online, but the plan is {total} · Check before approving': '{paid} online pay hua, par plan {total} ka hai · Approve se pehle check karo',
  'Approve makes them a member with their plan. Nothing is saved as paid.': 'Approve karne par yeh plan ke saath member ban jaate hain. Kuch bhi paid save nahi hota.',
  'Can you see {amount} from {name} in your bank or UPI app? Approve saves it as paid.':
    'Kya aapke bank ya UPI app mein {name} ke {amount} dikh rahe hain? Approve karne par yeh paid save hoga.',
  '{name} already has a plan that was sold at the desk: {plan}, until {day}. If you approve, they get one more plan. Do you want one more plan?':
    '{name} ke paas pehle se desk par becha hua plan hai: {plan}, {day} tak. Approve karne par unhe ek aur plan milega. Kya aap ek aur plan dena chahenge?',
  '{name} paid {paid}, but the plan is {total}. Approve saves {paid} as paid; the rest stays due.':
    '{name} ne {paid} pay kiya, par plan {total} ka hai. Approve karne par {paid} paid save hoga; baaki due rahega.',
  '{total} paid by UPI, they say · Check your bank before approving': 'Inke hisaab se {total} UPI se pay kiya · Approve se pehle apna bank check karo',
  '{total} · The online payment did not go through · Not paid': '{total} · Online payment nahi hua · Pay nahi kiya',
  '{total} · Started paying online, did not finish · Not paid': '{total} · Online pay shuru kiya, poora nahi kiya · Pay nahi kiya',
  'Approve makes them a member, with their plan and receipt.': 'Approve karne par yeh member ban jaate hain, plan aur receipt ke saath.',
  Approve: 'Approve',
  'Approve {name}': '{name} ko approve karo',
  'The plan they picked is no longer sold. Open Enquiries, tap Add as member and pick a plan.': 'Inka chuna hua plan ab nahi bikta. Enquiries kholo, Member banao dabao aur plan chuno.',
  'Someone else at the desk is approving this person now. Wait a minute and look again.':
    'Desk par koi aur abhi inhe approve kar raha hai. Ek minute ruko aur phir dekho.',
  'Their name or number could not be saved. Tap Make member to check them.': 'Inka naam ya number save nahi hua. Member banao dabakar check karo.',
  'Could not approve. Check your internet and try again.': 'Approve nahi hua. Internet check karo aur phir try karo.',
  'Download picture': 'Photo download karo',
  'Print it on A4 and stick it at the desk. On a phone, Print → “Save as PDF” also works. Use the picture for a print shop.':
    'Ise A4 par print karke desk par chipkao. Phone par Print → “Save as PDF” bhi chalta hai. Print shop ke liye photo use karo.',

  // ── F123 pass members (FITPASS, cultpass) ────────────────────────────────
  'Pass member': 'Pass member',
  'Pass members': 'Pass members',
  'Comes with {company}': '{company} se aate hain',
  'Comes with a pass (FITPASS, cultpass and others)': 'Pass se aate hain (FITPASS, cultpass aur doosre)',
  'They pay a pass company, not your gym. No plan and no dues, and never on the renewal list. Each visit counts for the pass company.':
    'Yeh pass company ko paise dete hain, aapke gym ko nahi. Na plan, na baaki paise, aur renewal list mein kabhi nahi. Har visit pass company ke liye gini jaati hai.',
  'Pass company': 'Pass company',
  '+ Other company': '+ Doosri company',
  'Pass company name': 'Pass company ka naam',
  'Pick or type the pass company.': 'Pass company chuno ya naam likho.',
  // R-829: the owner's tick box after a wrong pick.
  'Move {n} earlier {old} visits (since {day}) to {new} too': '{old} ki {n} purani visits ({day} se) ko bhi {new} mein daalo',
  'Move 1 earlier {old} visit ({day}) to {new} too': '{old} ki 1 purani visit ({day}) ko bhi {new} mein daalo',
  'Tick this only if {old} was picked by mistake. If you do not tick it, this visit stays with {old}. You may not be able to undo this later.':
    'Ise tabhi tick karein jab {old} galti se chuna gaya tha. Tick nahi karenge to yeh visit {old} mein hi rahegi. Baad mein ise shayad wapas nahi kar payenge.',
  'Tick this only if {old} was picked by mistake. If you do not tick it, these {n} visits stay with {old}. You may not be able to undo this later.':
    'Ise tabhi tick karein jab {old} galti se chuna gaya tha. Tick nahi karenge to yeh {n} visits {old} mein hi rahengi. Baad mein ise shayad wapas nahi kar payenge.',
  'Saved. 1 {old} visit moved to {new}.': 'Save ho gaya. {old} ki 1 visit {new} mein chali gayi.',
  'Saved. {n} {old} visits moved to {new}.': 'Save ho gaya. {old} ki {n} visits {new} mein chali gayin.',
  'Pass visit': 'Pass visit',
  'Pass counted today': 'Aaj ka pass gin liya',
  '{company} pays for each visit. Sell a membership only if they also want a plan of their own.':
    '{company} har visit ka paisa deta hai. Membership tabhi becho jab inhe apna plan bhi chahiye.',
  'Pass visit counted for {company}.': '{company} ke liye pass visit gin li.',
  'Pass visits this month': 'Is mahine ki pass visits',
  'For {company}': '{company} ke liye',
  'No dues on a pass': 'Pass par koi dues nahi',
  'Comes with {company}. No plan and no dues: {company} pays your gym for each visit.':
    '{company} se aate hain. Na plan, na baaki paise: {company} har visit ke paise aapke gym ko deti hai.',
  'Comes with {company}, so no plan is needed: {company} pays your gym for each visit. They still owe your gym {amount}.':
    '{company} se aate hain, isliye plan zaroori nahi: {company} har visit ke paise aapke gym ko deti hai. Aapke gym ke {amount} abhi baaki hain.',
  '{company} visit': '{company} visit',
  'Pass visits': 'Pass visits',
  'Back to visits': 'Visits par wapas',
  'Visits by FITPASS, cultpass and other pass members': 'FITPASS, cultpass aur doosre pass members ki visits',
  'Pass members pay a pass company like FITPASS or cultpass, and the company pays your gym for each visit. Match these counts with the company’s monthly payment.':
    'Pass members FITPASS ya cultpass jaisi company ko paise dete hain, aur company har visit ke paise aapke gym ko deti hai. Company ke mahine ke payment se yeh ginti milao.',
  Month: 'Mahina',
  'Pass members who came': 'Aaye hue pass members',
  'Download Excel file': 'Excel file download karo',
  'Visits by pass company': 'Pass company ke hisaab se visits',
  'No pass visits in {month}': '{month} mein koi pass visit nahi',
  'Add a pass member from Members, then check them in at the desk or let them scan your check-in QR. Each visit counts here.':
    'Members se pass member jodo, phir desk par check-in karo ya unhe aapka check-in QR scan karne do. Har visit yahan gini jaati hai.',
  People: 'Log',
  'Who came on a pass': 'Pass se kaun aaya',
  '{company} · last came {date}': '{company} · pichhli baar {date} ko aaye',
  '1 visit': '1 visit',
  '{n} visits': '{n} visits',
  'Exported 1 pass visit.': '1 pass visit export ho gayi.',
  'Exported {n} pass visits.': '{n} pass visits export ho gayi.',
  // ── F79 (R-328) Online payments: Settings -> Payments, Collect payment, shop orders, Today. Words: owner checks at UAT.
  Payments: 'Payments',
  'Let members pay you online. The money goes straight to your own account.': 'Members aapko online pay kar sakte hain. Paisa seedha aapke apne account mein aata hai.',
  'Back to settings': 'Settings par wapas',
  'UPI QR': 'UPI QR',
  'Your UPI ID {upi} is ready. Collect payment shows a QR with the amount; the member scans it with any UPI app.':
    'Aapka UPI ID {upi} taiyaar hai. Collect payment mein amount ke saath QR dikhta hai; member kisi bhi UPI app se scan karta hai.',
  'Add your gym’s UPI ID in Gym details. Then Collect payment can show a QR with the amount.':
    'Gym details mein apne gym ka UPI ID daalo. Phir Collect payment mein amount ke saath QR dikhega.',
  'The money comes to you directly. Tap Save payment when it shows in your UPI app or sound box.':
    'Paisa seedha aapko aata hai. Jab aapke UPI app ya sound box mein dikhe, tab Save payment dabao.',
  'Add UPI ID': 'UPI ID daalo',
  'Payment company': 'Payment company',
  'Connect your own Razorpay or Cashfree account. Members then pay by UPI, card or net banking from a link or QR, and the receipt is made by itself.':
    'Apna Razorpay ya Cashfree account jodo. Phir members link ya QR se UPI, card ya net banking se pay karte hain, aur receipt apne aap ban jaati hai.',
  'MettleUp takes no fee. Your payment company’s own charges apply.': 'MettleUp koi fee nahi leta. Aapki payment company ke apne charges lagte hain.',
  'Test mode': 'Test mode',
  'Test mode: no real money moves. Use your test keys.': 'Test mode: asli paisa nahi jaata. Apni test keys lagao.',
  'Test mode: no real money moves.': 'Test mode: asli paisa nahi jaata.',
  // R-528: the owner's two switches.
  'Where members can pay online': 'Members online kahan pay kar sakte hain',
  'Take payments in the member app': 'Member app mein payment lo',
  'Take payments when people join online': 'Online join karne walon se payment lo',
  'Add your UPI ID or connect a payment company first.': 'Pehle apni UPI ID daalo ya payment company connect karo.',
  'These switches are not switched on yet. Until then members pay in the app as now, and people who join online pay at the desk.':
    'Yeh switch abhi chalu nahi hue hain. Tab tak members app mein abhi jaise pay karte hain, aur online join karne waale desk par pay karte hain.',
  'Only the owner can change these.': 'Inhe sirf owner badal sakte hain.',
  // R-555: the switches card with only the member app switch (join payments held).
  'This switch is not switched on yet. Until then members pay in the app as now.':
    'Yeh switch abhi chalu nahi hua hai. Tab tak members app mein abhi jaise pay karte hain.',
  'Only the owner can change this.': 'Ise sirf owner badal sakte hain.',
  'Could not save. Check your internet and try again.': 'Save nahi hua. Internet check karo aur phir try karo.',
  'Saved.': 'Save ho gaya.',
  'Online payments are not switched on yet.': 'Online payments abhi chalu nahi hue hain.',
  'Online payments are not switched on yet. Until then, members can pay by the UPI QR above.':
    'Online payments abhi chalu nahi hue hain. Tab tak members upar wale UPI QR se pay kar sakte hain.',
  'Turn on the member app and sign in to connect a payment company.': 'Payment company jodne ke liye member app chalu karo aur sign in karo.',
  'Loading…': 'Load ho raha hai…',
  'Connected. Members can now pay you online.': 'Jud gaya. Ab members aapko online pay kar sakte hain.',
  'Not connected: the sign-in was cancelled.': 'Nahi juda: sign-in cancel ho gaya.',
  'Could not connect. Try again.': 'Jud nahi paaya. Phir se try karo.',
  Connected: 'Juda hua',
  Stopped: 'Band',
  'Payment links use the first connected company in this list.': 'Payment link is list ki pehli judi hui company se banta hai.',
  'Connect {name}': '{name} jodo',
  'Paste keys': 'Keys paste karo',
  'Open {name}': '{name} kholo',
  'Shown only while you type. After you connect, only its last 4 letters show.': 'Sirf type karte waqt dikhta hai. Jodne ke baad sirf aakhri 4 akshar dikhte hain.',
  'Testing the keys…': 'Keys check ho rahi hain…',
  'Test and connect': 'Check karke jodo',
  Disconnect: 'Hatao',
  '{name} connected. Payment links now use it.': '{name} jud gaya. Ab payment link isi se banenge.',
  'Disconnect {name}? Payment links stop until you connect again. Payments already made stay.':
    '{name} hatana hai? Phir se jodne tak payment link band rahenge. Jo payments ho chuke hain, woh rahenge.',
  '{name} disconnected.': '{name} hat gaya.',
  'Only the gym owner can connect a payment company.': 'Payment company sirf gym owner jod sakte hain.',
  'Not connected.': 'Juda nahi hai.',
  'Connected to your {name} account.': 'Aapke {name} account se juda hai.',
  'Connected with the key ending {hint}.': '{hint} par khatam hone wali key se juda hai.',
  'Your {name} account stopped this connection. Connect again to take payments online.':
    'Aapke {name} account ne yeh connection band kar diya. Online payment lene ke liye phir se jodo.',
  '{name} stopped accepting these keys. Paste your new keys to connect again.': '{name} ab yeh keys nahi le raha. Phir se jodne ke liye nayi keys paste karo.',
  '{name} did not accept these keys. Check them and try again.': '{name} ne yeh keys nahi maani. Check karke phir se try karo.',
  'No internet. Try again.': 'Internet nahi hai. Phir se try karo.',
  'In Razorpay, open Account & Settings, then API keys. Make a test key.': 'Razorpay mein Account & Settings kholo, phir API keys. Ek test key banao.',
  'In Cashfree, open Developers, then API keys. Use the Test keys.': 'Cashfree mein Developers kholo, phir API keys. Test keys lagao.',
  'In PayU, open Settings, then Key and Salt.': 'PayU mein Settings kholo, phir Key and Salt.',
  'In PhonePe Business, open Developer settings, then API keys.': 'PhonePe Business mein Developer settings kholo, phir API keys.',
  'by UPI': 'UPI se',
  'by card': 'card se',
  'by net banking': 'net banking se',
  online: 'online',
  'Paid {amount} {how}, after the link was closed.': '{amount} {how} pay hua, link band hone ke baad.',
  'Paid {amount} {how}.': '{amount} {how} pay hua.',
  'This link has run out. Make a new one.': 'Is link ka time khatam ho gaya. Naya banao.',
  'This link was cancelled.': 'Yeh link cancel ho gaya.',
  'The last try did not go through. They can try again.': 'Pichhli koshish nahi hui. Woh phir se try kar sakte hain.',
  'Waiting for the payment…': 'Payment ka intezaar…',
  'Pay {amount} to {payee}': '{payee} ko {amount} pay karo',
  'the gym': 'gym',
  'Pay online': 'Online pay',
  'The member paid online, but the receipt was not saved. The admin panel makes it by itself within 10 minutes if it stays open.':
    'Member ne online pay kar diya, par receipt save nahi hui. Admin panel khula rahe to woh 10 minute ke andar receipt apne aap bana dega.',
  '{name} needs the member’s mobile number for a payment link. Add it to the member, or show the UPI QR.':
    'Payment link ke liye {name} ko member ka mobile number chahiye. Member mein number daalo, ya UPI QR dikhao.',
  'The payment link could not be made just now. Show the UPI QR instead, or try again.': 'Abhi payment link nahi ban paaya. UPI QR dikhao, ya phir se try karo.',
  'Could not make the payment link. Try again.': 'Payment link nahi ban paaya. Phir se try karo.',
  '{payee}: please pay {amount} for {label}. Pay here: {url}': '{payee}: {label} ke liye {amount} pay kijiye. Yahan pay karein: {url}',
  'Show UPI QR for {amount}': '{amount} ka UPI QR dikhao',
  'Making the link…': 'Link ban raha hai…',
  'Make a payment link': 'Payment link banao',
  'Send to their app': 'Unke app mein bhejo',
  'Sent. They see it under My membership in the MettleUp app. Tap Save payment when the money shows.':
    'Bhej diya. Unhe MettleUp app mein My membership mein dikhega. Paisa dikhe tab Save payment dabao.',
  'Sent. If {name} has the MettleUp app, they see it under My membership. Tap Save payment when the money shows.':
    'Bhej diya. Agar {name} ke paas MettleUp app hai, to unhe yeh My membership mein dikhega. Paisa dikhe tab Save payment dabayein.',
  'This cannot reach {name} in the MettleUp app. Show the UPI QR, or take the payment here.':
    'Yeh {name} tak MettleUp app mein nahi pahunch sakta. UPI QR dikhayein, ya payment yahin lein.',
  'Add your gym’s UPI ID in Settings to show a UPI QR here.': 'Yahan UPI QR dikhane ke liye Settings mein apne gym ka UPI ID daalo.',
  'Open payments': 'Payments kholo',
  'UPI QR code to pay {amount}': '{amount} pay karne ka UPI QR code',
  'Scan with any UPI app: Google Pay, PhonePe, Paytm or BHIM.': 'Kisi bhi UPI app se scan karo: Google Pay, PhonePe, Paytm ya BHIM.',
  'Copy UPI ID': 'UPI ID copy karo',
  'When the money shows in your UPI app or sound box, tap Save payment.': 'Jab paisa aapke UPI app ya sound box mein dikhe, Save payment dabao.',
  'Hide QR': 'QR chhupao',
  'QR code of the payment link for {amount}': '{amount} ke payment link ka QR code',
  'Scan with the phone camera to pay by UPI, card or net banking on {name}.': 'Phone camera se scan karo aur {name} par UPI, card ya net banking se pay karo.',
  'Receipt saved.': 'Receipt save ho gayi.',
  'A member': 'Ek member',
  'Paid online, receipt not made': 'Online pay hua, receipt nahi bani',
  'These members paid online, but the receipt could not be made by itself. Tap Save under each one. With no Save, sell them a plan on their member page first.':
    'In members ne online pay kiya, par receipt apne aap nahi ban paayi. Har ek ke neeche Save dabao. Save nahi dikhe to pehle unke member page par plan becho.',
  // R-950 B1 family (10 Dec 2026): one-tap save with the payment's own once-only id.
  'They paid on your join page, but were made a member without Approve. They may have paid twice: check, and refund one if so. If not, tap Save.':
    'Inhone aapke join page par pay kiya, par Approve ke bina member bane. Ho sakta hai do baar pay kiya ho: check karo, aur aisa ho to ek refund karo. Nahi to Save dabao.',
  'Saved as receipt {no}.': 'Receipt {no} mein save ho gaya.',
  'Save it to': 'Kis plan mein save karna hai',
  '{plan} from {day}, {due} due': '{plan}, {day} se, {due} baaki',
  'Only {due} is due on this plan, so {extra} is extra: give it back to them.': 'Is plan par sirf {due} baaki hai, isliye {extra} zyada hai: woh unhe wapas do.',
  'Only {due} is due on this plan, so {extra} is extra. They also owe money on another plan, so do not give it back yet.':
    'Is plan par sirf {due} baaki hai, isliye {extra} zyada hai. Unke doosre plan par bhi paisa baaki hai, isliye abhi wapas mat do.',
  'Save {amount} as a receipt': '{amount} receipt mein save karo',
  'Save {amount}': '{amount} save karo',
  'Clear this line': 'Yeh line hatao',
  '{name} paid {amount} online': '{name} ne {amount} online pay kiya',
  'The plan this was for is no longer there.': 'Jis plan ke liye yeh tha, woh ab nahi hai.',
  'It is more than what is due on that plan now. They may have paid twice: check, and refund one if so.':
    'Yeh us plan par abhi baaki amount se zyada hai. Ho sakta hai unhone do baar pay kiya ho: check karo, aur aisa ho toh ek wapas karo.',
  'Open member': 'Member kholo',
  'I saved it': 'Maine save kar diya',
  // Payment sweep (R-542): test payments, and join payments nobody approved.
  '{name} paid {amount} in test mode': '{name} ne test mode mein {amount} pay kiya',
  'Test mode: no real money came in, so no receipt was made. Collect the fee at the desk.': 'Test mode: asli paise nahi aaye, isliye receipt nahi bani. Fees desk par lo.',
  'They paid on your join page, but were made a member without Approve. They may have paid twice: check, and refund one if so. If not, save this payment on their member page.':
    'Inhone aapke join page par pay kiya, par Approve ke bina member bane. Ho sakta hai do baar pay kiya ho: check karo, aur aisa ho to ek refund karo. Nahi to yeh payment unke member page par save karo.',
  // Payment sweep, review round 2 (R-542): Make member closes the open payment; Approve asks the company once more.
  '{name} has just paid online. Tap Approve instead.': '{name} ne abhi online pay kiya hai. Iski jagah Approve dabao.',
  'Could not check their online payment. Check your internet and try again.': 'Inka online payment check nahi hua. Internet check karo aur phir try karo.',
  'This online payment was refunded, so nothing was saved. Ask them how they will pay.':
    'Yeh online payment refund ho gaya, isliye kuch save nahi hua. Unse poochho ki woh kaise pay karenge.',
  'Got it': 'Theek hai',
  'Test mode: no real money came in, so no receipt was saved.': 'Test mode: asli paise nahi aaye, isliye receipt save nahi hui.',
  // Payment review round 3 (R-550): the desk takes cash or QR for something the member has just paid online.
  'This member': 'Yeh member',
  '{name} has just paid {amount} online, so this payment was not saved. The receipt for their online payment is made by itself in a few minutes.':
    '{name} ne abhi {amount} online pay kiya hai, isliye yeh payment save nahi hua. Online payment ki receipt kuch minute mein apne aap ban jayegi.',
  '{name} has just paid {amount} online for this order, so do not take money for it. Tap "Collected (paid)" again to hand it over.':
    '{name} ne is order ke liye abhi {amount} online pay kiya hai, isliye iske paise mat lo. Saman dene ke liye "Collected (paid)" phir se dabao.',
  // Payment review round 4 (R-554): the company did not answer the "same account?" check; a refunded online fee.
  'Could not check with {name}. Try again.': '{name} se check nahi ho paaya. Phir se try karo.',
  'This payment was refunded at the payment company, so no receipt was made. Ask them how they will pay.':
    'Yeh payment, payment company par refund ho gaya, isliye receipt nahi bani. Unse poochho ki woh kaise pay karenge.',
  // ── F201 AI Assistant (12 Nov 2026, R-471): words the owner approves before it goes live ──
  'AI Assistant': 'AI Assistant',
  'Open the AI Assistant': 'AI Assistant kholo',
  'Close the AI Assistant': 'AI Assistant band karo',
  'Ask a question or give a task, in Hindi or English': 'Hindi ya English mein sawaal poochho ya kaam do',
  'Ask or give a task, in Hindi or English': 'Hindi ya English mein poochho ya kaam do',
  'Ask or give a task': 'Poochho ya kaam do',
  '1 idea for today': 'Aaj ke liye 1 idea',
  '{n} ideas for today': 'Aaj ke liye {n} ideas',
  'Write birthday wishes': 'Birthday wishes likho',
  'Write a {festival} greeting': '{festival} ki badhai likho',
  'Write a renewal reminder': 'Renewal reminder likho',
  'Write a fee reminder': 'Fee reminder likho',
  'Write a we miss you message': 'Hum aapko miss kar rahe hain wala message likho',
  'Write a come-back offer': 'Wapas aane ka offer likho',
  'Show the summary': 'Summary dikhao',
  'Message: {title}': 'Message: {title}',
  'Expense {amount}': 'Kharcha {amount}',
  'Get more credits': 'Aur credits lo',
  Ask: 'Poochho',
  History: 'History',
  'Today for you': 'Aaj aapke liye',
  'Try saying': 'Aise bolkar dekhiye',
  'See all {n} things it can do': 'Yeh jo {n} kaam kar sakta hai, sab dekho',
  'Asking is free. A task uses credits only when you send or save it.': 'Poochhna free hai. Kaam ke credits tabhi lagte hain jab aap use bhejenge ya save karenge.',
  'Thinking…': 'Soch raha hai…',
  'Start a new chat': 'Nayi baat shuru karo',
  'Speak a request': 'Bolkar batao',
  'Ask the AI Assistant': 'AI Assistant se poochho',
  'What the AI Assistant can do': 'AI Assistant kya kar sakta hai',
  'Tap one to put it in the box. Change it, then ask.': 'Kisi ek par tap karke use box mein daalo. Badlo, phir poochho.',
  'History could not load. Check the internet and try again.': 'History nahi khul payi. Internet check karke phir try karo.',
  'Nothing yet. Tasks you give the AI Assistant show here.': 'Abhi kuch nahi. AI Assistant ko diye gaye kaam yahan dikhenge.',
  'Messages to members': 'Members ko messages',
  'Members and plans': 'Members aur plans',
  'Questions about the gym': 'Gym ke baare mein sawaal',
  'Help with settings': 'Settings mein madad',
  'Not sent': 'Nahi bheja',
  'Did not work': 'Nahi hua',
  'A task': 'Ek kaam',
  '1 credit': '1 credit',
  '{n} credits': '{n} credits',
  '{n} AI credits. Open AI credits.': '{n} AI credits. AI credits kholo.',
  'A question back': 'Aapse ek sawaal',
  'Type your answer in the box below.': 'Apna jawab neeche box mein likho.',
  'Where to do it': 'Yeh kahan hoga',
  'Open {page}': '{page} kholo',
  'Free. This never uses credits.': 'Free. Ismein kabhi credit nahi lagta.',
  'Something the assistant cannot do': 'Yeh kaam assistant nahi kar sakta',
  'The assistant cannot do this.': 'Assistant yeh nahi kar sakta.',
  'The AI Assistant cannot write diet plans yet. Make one in Diet plans: start from a ready plan and change it for the member.': 'AI Assistant abhi diet plan nahi likh sakta. Diet plans mein banao: ek ready plan se shuru karke member ke hisaab se badlo.',
  'A how-to question': 'Kaise karein wala sawaal',
  'This is a how-to question. Help and feedback answers it, step by step.': 'Yeh kaise karein wala sawaal hai. Help aur feedback iska jawab step by step deta hai.',
  'Which member?': 'Kaun sa member?',
  'No member found': 'Koi member nahi mila',
  'Nobody right now.': 'Abhi koi nahi.',
  'See all {n} in {page}': '{page} mein sab {n} dekho',
  'Free. Questions never use credits.': 'Free. Sawaalon mein kabhi credit nahi lagta.',
  'Show all {n}': 'Saare {n} dikhao',
  'Mobile ends in {end}': 'Mobile ke aakhri 4 digit {end}',
  '{plan}, mobile ends in {end}': '{plan}, mobile ke aakhri 4 digit {end}',
  '{n} members are called {name}. Which one?': '{name} naam ke {n} members hain. Kaun sa?',
  'Nobody called “{name}” is on your members list.': 'Aapki members list mein “{name}” naam ka koi nahi hai.',
  'Cancelled. Nothing was sent or saved, and no credit was used.': 'Cancel ho gaya. Kuch bheja ya save nahi hua, aur koi credit nahi laga.',
  'Done.': 'Ho gaya.',
  '{n} without the app: send on WhatsApp': 'Bina app wale {n}: WhatsApp par bhejo',
  'All {n} done on WhatsApp: open the list': 'WhatsApp par sab {n} ho gaye: list kholo',
  '{action} · 1 credit': '{action} · 1 credit',
  '{action} · {credits} credits': '{action} · {credits} credits',
  'Working…': 'Kaam chal raha hai…',
  'Message to your members': 'Aapke members ko message',
  'Who gets it': 'Kisko jayega',
  'Everyone · 1 member': 'Sabko · 1 member',
  'Everyone · {n} members': 'Sabko · {n} members',
  'The app list could not load.': 'App wali list nahi khul payi.',
  '1 has the app': '1 ke paas app hai',
  '{n} have the app': '{n} ke paas app hai',
  'This group could not be found.': 'Yeh group nahi mila.',
  Type: 'Kis tarah ka',
  English: 'English',
  Hindi: 'Hindi',
  Both: 'Dono',
  '{gym} · how members see it': '{gym} · members ko aisa dikhega',
  '(no title yet)': '(abhi title nahi)',
  '(no words yet)': '(abhi likha nahi)',
  Title: 'Title',
  'Done editing': 'Badalna ho gaya',
  'Edit the words': 'Shabd badlo',
  Shorter: 'Chhota karo',
  'Add last date of offer': 'Offer ki aakhri date jodo',
  'More polite': 'Aur vinamra',
  'More festive': 'Aur tyohaar jaisa',
  'Add Hindi': 'Hindi jodo',
  // R-501 (14 Nov 2026): Hindi or Both on a message the AI wrote in English. Words: owner checks at UAT.
  'You changed only the English words. The Hindi words are still the old ones. Read them before you send.': 'Aapne sirf English ke shabd badle hain. Hindi ke shabd abhi purane hain. Bhejne se pehle unhe padh lijiye.',
  'You changed only the Hindi words. The English words are still the old ones. Read them before you send.': 'Aapne sirf Hindi ke shabd badle hain. English ke shabd abhi purane hain. Bhejne se pehle unhe padh lijiye.',
  'To send it in Hindi, tap Hindi or Both. The AI writes the Hindi words first, for free.': 'Hindi mein bhejne ke liye Hindi ya Dono dabao. AI pehle Hindi mein likhega, free mein.',
  'Writing the Hindi words…': 'Hindi mein likh rahe hain…',
  // Fresh eyes (14 Nov 2026): the failure line says what Send does now, and "Try Hindi again" sits under it.
  'The Hindi words could not be written. The message will go in English only, unless you try again.': 'Hindi mein nahi likh paaye. Message sirf English mein jayega, jab tak aap phir se try nahi karte.',
  'Try Hindi again': 'Hindi phir se try karo',
  'This message was changed 5 times, so Hindi cannot be added here. Ask the AI Assistant again for the message in Hindi.': 'Yeh message 5 baar badla ja chuka hai, isliye yahan Hindi nahi jud sakti. AI Assistant se phir se Hindi mein message maango.',
  'None of these members has the MettleUp app yet, so the message cannot go in the app. Send it on WhatsApp below.': 'In members mein se kisi ke paas abhi MettleUp app nahi hai, isliye message app mein nahi jayega. Neeche WhatsApp par bhejo.',
  When: 'Kab',
  Now: 'Abhi',
  Later: 'Baad mein',
  'Send on': 'Kab bhejna hai',
  'A receipt is made, the same as when you renew by hand.': 'Raseed banti hai, bilkul waise jaise aap khud renew karte hain.',
  'A receipt is made, the same as when you add a member by hand.': 'Raseed banti hai, bilkul waise jaise aap khud member jodte hain.',
  'A receipt is made, the same as when you record a payment by hand.': 'Raseed banti hai, bilkul waise jaise aap khud payment likhte hain.',
  'Done changing': 'Badalna ho gaya',
  'Change something': 'Kuch badlo',
  '{amount} {method}': '{amount} {method}',
  'Nothing now': 'Abhi kuch nahi',
  'No plan yet': 'Abhi koi plan nahi',
  '(list price {amount})': '(list price {amount})',
  Name: 'Naam',
  Mobile: 'Mobile',
  Dates: 'Dates',
  Price: 'Daam',
  'Paid now': 'Abhi diye',
  'Paid by': 'Kaise diye',
  Amount: 'Amount',
  Note: 'Note',
  'Extra days': 'Extra din',
  'New end date': 'Nayi aakhri date',
  Why: 'Kyon',
  'Interested in': 'Kismein interest',
  'Call back on': 'Kab call karna hai',
  For: 'Kiske liye',
  Date: 'Date',
  'Starts on': 'Kab se shuru',
  Spoken: 'Bola gaya',
  News: 'Khabar',
  Offer: 'Offer',
  Event: 'Event',
  'Gym closed': 'Gym band',
  'Timing change': 'Timing badli',
  Reminder: 'Reminder',
  'Add a new member': 'Naya member jodo',
  'Renew a plan': 'Plan renew karo',
  'Record a payment': 'Payment likho',
  'Extend a plan': 'Plan badhao',
  'Save an enquiry': 'Enquiry save karo',
  'Save an expense': 'Kharcha save karo',
  'Workout plan': 'Workout plan',
  'Diet plan': 'Diet plan',
  'Save renewal': 'Renewal save karo',
  'Save payment': 'Payment save karo',
  'Extend plan': 'Plan badhao',
  'Save enquiry': 'Enquiry save karo',
  'Save expense': 'Kharcha save karo',
  'Save workout plan': 'Workout plan save karo',
  'Save diet plan': 'Diet plan save karo',
  'Ask MettleUp for credits': 'MettleUp se credits maango',
  'Send now': 'Abhi bhejo',
  'Send on {when}': '{when} ko bhejo',
  'Send now to 1 member': '1 member ko abhi bhejo',
  'Send on {when} to 1 member': '1 member ko {when} ko bhejo',
  'Send now to {n} members': '{n} members ko abhi bhejo',
  'Send on {when} to {n} members': '{n} members ko {when} ko bhejo',
  'Closed on': 'Kis din band',
  'Timing changes on': 'Kis din se timing badli',
  'Pick the day the gym is closed.': 'Gym kis din band hai, woh din chuno.',
  'Pick the day the timing changes.': 'Timing kis din badal rahi hai, woh din chuno.',
  'This day has passed. Pick today or a later day.': 'Yeh din nikal gaya. Aaj ya aage ka din chuno.',
  'This would reach members after that day. Pick an earlier time, or Now.': 'Yeh members tak us din ke baad pahunchega. Pehle ka time chuno, ya Abhi.',
  'the page': 'page',
  'AI credits': 'AI credits',
  'You have': 'Aapke paas hain',
  credit: 'credit',
  credits: 'credits',
  "{n} of them are this month's free credits. They are used first and end on {day}.": 'Inmein se {n} is mahine ke free credits hain. Yeh pehle lagte hain aur {day} ko khatam ho jaate hain.',
  'Your credits are running low. Questions stay free.': 'Aapke credits kam bache hain. Sawaal free hi rahenge.',
  'You have no credits left. Questions stay free.': 'Aapke credits khatam ho gaye. Sawaal free hi rahenge.',
  // F209 (14 Nov 2026): AI questions paid from the gym's credits (supabase 0078), shown once the server counts them.
  'You have no credits left. Members now get help pages instead of AI answers.': 'Aapke credits khatam ho gaye. Ab members ko AI jawab ki jagah help pages milenge.',
  'Your credits are running low. When they run out, members get help pages instead of AI answers.': 'Aapke credits kam bache hain. Khatam hone par members ko AI jawab ki jagah help pages milenge.',
  '{n} AI questions': '{n} AI sawaal',
  'AI questions': 'AI sawaal',
  You: 'Aap',
  'Your staff': 'Aapka staff',
  'Gym page visitors': 'Gym page dekhne wale',
  'AI questions and drafts': 'AI sawaal aur drafts',
  '{n} for 1 credit': '{n} sawaal 1 credit mein',
  'Speaking instead of typing': 'Likhne ki jagah bolna',
  'AI questions this month': 'Is mahine ke AI sawaal',
  'These questions used 1 credit.': 'In sawaalon mein 1 credit laga.',
  'These questions used {n} credits.': 'In sawaalon mein {n} credits lage.',
  'Each member can ask the AI {n} questions a day.': 'Har member din mein AI se {n} sawaal pooch sakta hai.',
  'Each member can ask the AI 1 question a day.': 'Har member din mein AI se 1 sawaal pooch sakta hai.',
  'Every {n} AI questions use 1 credit. A task uses credits when you send or save it.': 'Har {n} AI sawaal mein 1 credit lagta hai. Kaam ke credits tab lagte hain jab aap use bhejenge ya save karenge.',
  // R-531 (14 Nov 2026, decision #98 = B, supabase 0083): owner and staff ask free; members' AI answers use credits.
  '{n} AI answers for members': 'Members ke {n} AI jawab',
  'AI questions from you and your staff': 'Aapke aur aapke staff ke AI sawaal',
  'AI answers for members': 'Members ke AI jawab',
  'Members can get AI answers': 'Members ko AI jawab mil sakte hain',
  'Members get help pages instead of AI answers.': 'Members ko AI jawab ki jagah help pages milenge.',
  'Monthly limit, in credits': 'Mahine ki limit, credits mein',
  'Type a number from 0 to {n}.': '0 se {n} tak ka number likho.',
  'With 0, members get help pages instead of AI answers.': '0 rakhne par members ko AI jawab ki jagah help pages milenge.',
  'This gives members up to {n} AI answers a month. After that, they get help pages until the month ends.': 'Isse members ko mahine mein {n} tak AI jawab milenge. Uske baad mahina khatam hone tak unhe help pages milenge.',
  '1 answer': '1 jawab',
  '{n} answers': '{n} jawab',
  'Used this month: {answers} ({credits}).': 'Is mahine laga: {answers} ({credits}).',
  'Not saved. Check your internet and try again.': 'Save nahi hua. Internet dekho aur phir try karo.',
  '1 AI question left today.': 'Aaj 1 AI sawaal bacha hai.',
  '{n} AI questions left today.': 'Aaj {n} AI sawaal bache hain.',
  "You have used today's {n} AI questions. Your credits are safe. Ask again tomorrow.": 'Aaj ke {n} AI sawaal ho gaye. Aapke credits safe hain. Kal phir poochhiye.',
  "You have used today's AI questions. Your credits are safe. Ask again tomorrow.": 'Aaj ke AI sawaal ho gaye. Aapke credits safe hain. Kal phir poochhiye.',
  'Your gym has no AI credits left. Tap your credits at the top to get more.': 'Aapke gym ke AI credits khatam ho gaye. Aur lene ke liye upar credits par tap karo.',
  'AI answers are paused for your gym. Write to MettleUp from Help and feedback to turn them back on.': 'Aapke gym ke AI jawab abhi band hain. Phir chalu karwane ke liye Help aur feedback se MettleUp ko likho.',
  'What uses credits': 'Credits kismein lagte hain',
  'Questions, voice, drafts': 'Sawaal, voice, drafts',
  Free: 'Free',
  'Message sent, or member, renewal, extension, payment, enquiry or expense saved': 'Message bheja, ya member, renewal, extension, payment, enquiry ya expense save kiya',
  'Write to MettleUp in Help and feedback and say how many credits you want. MettleUp adds them to your gym.': 'Help aur feedback mein MettleUp ko likho ki aapko kitne credits chahiye. MettleUp unhe aapke gym mein jod dega.',
  'Recently used': 'Haal mein',
  'Work that you do yourself, without the AI, is free. One message uses 1 credit, for any number of members.':
    'Jo kaam aap AI ke bina khud karte hain, woh free hai. Ek message mein 1 credit lagta hai, chahe kitne bhi members hon.',
  'Starter credits': 'Shuruaati credits',
  'Free credits for this month': 'Is mahine ke free credits',
  'Unused free credits ended': 'Bache free credits khatam hue',
  'Credits bought': 'Khareede credits',
  'Credits from MettleUp': 'MettleUp se credits',
  'Credits given back': 'Credits wapas mile',
  'A change': 'Ek badlav',
  'Send to AI Assistant': 'AI Assistant ko bhejo',
  Close: 'Band karo',
  'Reading what you said…': 'Aapki baat padh raha hai…',
  'Listening… speak in Hindi, English or both': 'Sun raha hai… Hindi, English ya dono mein bolo',
  'Up to {n} seconds': '{n} second tak',
  'What I heard (you can fix it)': 'Maine yeh suna (aap theek kar sakte hain)',
  'The microphone is blocked. Allow it in the browser, or type instead.': 'Microphone band hai. Browser mein allow karo, ya likh do.',
  'No microphone was found. Type instead.': 'Koi microphone nahi mila. Likh do.',
  'That was too short. Try again and speak a little longer.': 'Yeh bahut chhota tha. Phir try karo aur thoda lamba bolo.',
  'The recording did not work. Type instead.': 'Recording nahi hui. Likh do.',
  'Nothing was heard. Try again, closer to the microphone.': 'Kuch sunai nahi diya. Microphone ke paas aakar phir try karo.',
  'The AI could not be reached. Check the internet and try again.': 'AI tak nahi pahunch paaye. Internet check karke phir try karo.',
  'The AI took too long. Try again.': 'AI ne bahut der laga di. Phir try karo.',
  'The AI did not answer. Try again, or say it another way.': 'AI ne jawab nahi diya. Phir try karo, ya doosre tareeke se bolo.',
  // R-488: today's free questions (13 Nov 2026).
  '1 free question left today.': 'Aaj 1 free sawaal bacha hai.',
  '{n} free questions left today.': 'Aaj {n} free sawaal bache hain.',
  "You have used today's {n} free questions. Your credits are safe. Ask again tomorrow.": 'Aaj ke {n} free sawaal ho gaye. Aapke credits safe hain. Kal phir poochhiye.',
  "You have used today's free questions. Your credits are safe. Ask again tomorrow.": 'Aaj ke free sawaal ho gaye. Aapke credits safe hain. Kal phir poochhiye.',
  'No more free questions today. Ask again tomorrow.': 'Aaj ke free sawaal khatam. Kal phir poochhiye.',
  'The AI Assistant did not understand. Say it another way.': 'AI Assistant samjha nahi. Doosre tareeke se bolo.',
  '{words} Your credit was given back.': '{words} Aapka credit wapas mil gaya.',
  '{words} Your next try here will not use another credit.': '{words} Yahan dobara try karne par aur credit nahi lagega.',
  'That did not work. Check the internet and try again.': 'Yeh nahi hua. Internet check karke phir try karo.',
  '{name} is added.': '{name} jud gaye.',
  'Plan renewed.': 'Plan renew ho gaya.',
  'Payment saved.': 'Payment save ho gaya.',
  'Plan extended by {days} days.': 'Plan {days} din badh gaya.',
  'Plan extended by 1 day.': 'Plan 1 din badh gaya.',
  'Enquiry saved.': 'Enquiry save ho gayi.',
  'Expense saved.': 'Kharcha save ho gaya.',
  'Diet plan saved. Send it to members from Diet plans.': 'Diet plan save ho gaya. Diet plans se members ko bhejo.',
  'This group could not be found. Pick another.': 'Yeh group nahi mila. Koi aur chuno.',
  'Sent to {app} in the app. 1 member without the app is ready on WhatsApp.': 'App mein {app} ko bheja. Bina app wala 1 member WhatsApp par ready hai.',
  'Sent to {app} in the app. {wa} members without the app are ready on WhatsApp.': 'App mein {app} ko bheja. Bina app wale {wa} members WhatsApp par ready hain.',
  'Sent to {app} in the app.': 'App mein {app} ko bheja.',
  'Goes out {when} to {app} in the app.': 'App mein {app} ko {when} ko jayega.',
  'Goes out {when} to {app} in the app. 1 member without the app can get it on WhatsApp. Use the button below now, or that day in Messages & offers, under “Sent in the app”.':
    'App mein {app} ko {when} ko jayega. Bina app wale 1 member ko WhatsApp par bhej sakte hain. Neeche ka button abhi dabao, ya us din Messages aur offers mein “Sent in the app” ke neeche.',
  'Goes out {when} to {app} in the app. {wa} members without the app can get it on WhatsApp. Use the button below now, or that day in Messages & offers, under “Sent in the app”.':
    'App mein {app} ko {when} ko jayega. Bina app wale {wa} members ko WhatsApp par bhej sakte hain. Neeche ka button abhi dabao, ya us din Messages aur offers mein “Sent in the app” ke neeche.',
  'Goes out {when} to {app} in the app. 1 member without the app can get it on WhatsApp. Use the button below now, or that day in Messages & offers, under “Sent in the app”, on this phone or computer only.':
    'App mein {app} ko {when} ko jayega. Bina app wale 1 member ko WhatsApp par bhej sakte hain. Neeche ka button abhi dabao, ya us din Messages aur offers mein “Sent in the app” ke neeche, sirf isi phone ya computer par.',
  'Goes out {when} to {app} in the app. {wa} members without the app can get it on WhatsApp. Use the button below now, or that day in Messages & offers, under “Sent in the app”, on this phone or computer only.':
    'App mein {app} ko {when} ko jayega. Bina app wale {wa} members ko WhatsApp par bhej sakte hain. Neeche ka button abhi dabao, ya us din Messages aur offers mein “Sent in the app” ke neeche, sirf isi phone ya computer par.',
  'This message was cancelled or taken back, so there is no WhatsApp button any more.':
    'Yeh message cancel hua ya wapas le liya gaya, isliye ab WhatsApp button nahi hai.',
  'None of these members has the MettleUp app or a full mobile number, so this message cannot reach them.':
    'In members mein se kisi ke paas MettleUp app ya poora mobile number nahi hai, isliye yeh message un tak nahi pahunchega.',
  '{x} of {n} done on WhatsApp. This counts only what was sent from this phone or computer.':
    'WhatsApp par {n} mein se {x} ko bheja. Yeh ginti sirf isi phone ya computer se bheje hue messages ki hai.',
  'Only the app message goes out by itself. You send the WhatsApp ones from your own phone.':
    'Sirf app wala message apne aap jayega. WhatsApp wale aap apne phone se bhejte hain.',
  'Some members of this group may not have the app. To send it to them on WhatsApp, write the message again above and pick the group.':
    'Is group ke kuch members ke paas app shayad nahi hai. Unhe WhatsApp par bhejne ke liye, message upar phir se likho aur group chuno.',
  'A member with this mobile number already exists.': 'Is mobile number ka member pehle se hai.',
  'You have no AI credits left. Ask MettleUp for credits to send this.': 'Aapke AI credits khatam ho gaye. Ise bhejne ke liye MettleUp se credits maango.',
  'This was done already.': 'Yeh pehle hi ho chuka hai.',
  'The AI credits could not be checked. Check the internet and try again.': 'AI credits check nahi ho paaye. Internet check karke phir try karo.',
  'Birthdays today: {n}': 'Aaj birthday: {n}',
  // R-608 (owner, 16 Nov 2026): the automatic birthday wish is on, so only the members it will not reach.
  'Birthdays today, no automatic wish: {n}': 'Aaj birthday, automatic wish nahi: {n}',
  'Birthdays today, no automatic wish': 'Aaj birthday, automatic wish nahi',
  'Wish {names}': '{names} ko wish karo',
  'Wish the other {n}': 'Baaki {n} ko wish karo',
  'Gets the automatic wish at 9:30 am': 'Subah 9:30 baje app mein automatic wish milegi',
  'No automatic wish': 'Automatic wish nahi',
  '1 member gets no automatic birthday wish today': 'Aaj 1 member ko automatic birthday wish nahi milegi',
  '{n} members get no automatic birthday wish today': 'Aaj {n} members ko automatic birthday wish nahi milegi',
  // R-593 (owner, 16 Nov 2026): the names on an idea and its "See who" (for his read-aloud check).
  '{names}': '{names}',
  '{names} and {n} more': '{names} aur baaki {n}',
  '{name}: no visit in {days} days': '{name}: {days} din se nahi aaye',
  '{name}: no visit in 1 day': '{name}: 1 din se nahi aaye',
  '{name}: joined {days} days ago, no visit yet': '{name}: {days} din pehle jude, ab tak nahi aaye',
  '{name}: joined 1 day ago, no visit yet': '{name}: 1 din pehle jude, ab tak nahi aaye',
  'See who': 'Kaun hain, dekho',
  'Nobody is on this list now.': 'Abhi is list mein koi nahi hai.',
  '{festival} is today': '{festival} aaj hai',
  '{festival} is tomorrow': '{festival} kal hai',
  '{festival} is expected today (the moon decides the day)': '{festival} aaj hone ki ummeed hai (din chaand se tay hota hai)',
  '{festival} is expected tomorrow (the moon decides the day)': '{festival} kal hone ki ummeed hai (din chaand se tay hota hai)',
  '{festival} is around {days} days away': '{festival} lagbhag {days} din mein hai',
  '{festival} is in {days} days': '{festival} {days} din mein hai',
  'Plans ending in the next 7 days: {n}': 'Agle 7 din mein khatam hone wale plans: {n}',
  'Fees due: {n} members, {amount}': 'Fees baaki: {n} members, {amount}',
  'Fees due: 1 member, {amount}': 'Fees baaki: 1 member, {amount}',
  'Not seen for {days}+ days: {n}': '{days}+ din se nahi aaye: {n}',
  'Plans ended in the last {days} days: {n}': 'Pichhle {days} din mein khatam hue plans: {n}',
  'Your week in numbers': 'Aapka hafta, numbers mein',
  'Only the gym owner can see money totals.': 'Paise ka total sirf gym owner dekh sakte hain.',
  'Ended {day}': '{day} ko khatam',
  'Ends today': 'Aaj khatam',
  'Ends {day}': '{day} ko khatam hoga',
  'Never came': 'Kabhi nahi aaye',
  'Last came {days} days ago': 'Aakhri baar {days} din pehle aaye',
  'Last came 1 day ago': 'Aakhri baar 1 din pehle aaye',
  'Members on your list': 'Aapki list ke members',
  'Members with a running plan': 'Chalte plan wale members',
  'Plans ending in the next {days} days': 'Agle {days} din mein khatam hone wale plans',
  'These days have not come yet.': 'Yeh din abhi nahi aaye hain.',
  'Plans ending in the next 1 day': 'Agle 1 din mein khatam hone wale plans',
  'Send them a renewal reminder': 'Unhe renewal reminder bhejo',
  'Plans that ended in the last {days} days': 'Pichhle {days} din mein khatam hue plans',
  'Plans that ended in the last 1 day': 'Pichhle 1 din mein khatam hue plans',
  'Send them a come-back offer': 'Unhe wapas aane ka offer bhejo',
  'Running plan, no visit in {days} days': 'Plan chal raha hai, {days} din se nahi aaye',
  'Running plan, no visit in 1 day': 'Plan chal raha hai, 1 din se nahi aaye',
  'Running plan, no visit in {days} days. Days when nobody came to the gym are not counted.': 'Plan chal raha hai, {days} din se nahi aaye. Jin dino gym mein koi nahi aaya, woh din nahi gine.',
  'Running plan, no visit in 1 day. Days when nobody came to the gym are not counted.': 'Plan chal raha hai, 1 din se nahi aaye. Jin dino gym mein koi nahi aaya, woh din nahi gine.',
  'Members who stopped coming': 'Aana band karne wale members',
  'Send them a “we miss you” message': 'Unhe “we miss you” message bhejo',
  'Send birthday wishes': 'Birthday wishes bhejo',
  'Birthdays in the next 7 days': 'Agle 7 din ke birthdays',
  'Birthday {day}': 'Birthday {day}',
  'Joined in the last {days} days': 'Pichhle {days} din mein jude',
  'Joined in the last 1 day': 'Pichhle 1 din mein jude',
  'Joined {day}': '{day} ko jude',
  'No plan called “{name}”.': '“{name}” naam ka koi plan nahi hai.',
  'On the {plan} plan now': 'Abhi {plan} plan par',
  'No batch called “{name}”.': '“{name}” naam ka koi batch nahi hai.',
  'In the {batch} batch': '{batch} batch mein',
  'Training with {trainer} now': 'Abhi {trainer} ke saath training',
  '{n} sessions left': '{n} sessions bache',
  '1 session left': '1 session bacha',
  'Members who owe fees': 'Jinki fees baaki hai',
  'The app list could not load. Check the internet and try again.': 'App wali list nahi khul payi. Internet check karke phir try karo.',
  'Members without the app': 'Bina app wale members',
  'Invite them to the app': 'Unhe app par bulao',
  'Members with no plan': 'Bina plan wale members',
  'Send them an offer': 'Unhe offer bhejo',
  'Add {name} as a new member': '{name} ko naya member jodo',
  '{amount} · owed for {days} days': '{amount} · {days} din se baaki',
  '{amount} · owed for 1 day': '{amount} · 1 din se baaki',
  'Fees due: {n} members': 'Fees baaki: {n} members',
  'Fees due: 1 member': 'Fees baaki: 1 member',
  'Send them a fee reminder': 'Unhe fees reminder bhejo',
  '{name} owes nothing.': '{name} ka kuch baaki nahi hai.',
  '{amount} · from {day}': '{amount} · {day} se',
  '{name} owes': '{name} ka baaki',
  '{amount} · {n} receipts': '{amount} · {n} raseed',
  '{amount} · 1 receipt': '{amount} · 1 raseed',
  'Fees collected {when}, by plan': '{when} ka fees collection, plan ke hisaab se',
  'Spent {when}': '{when} ka kharcha',
  'Profit {when}': '{when} ka munafa',
  'Loss {when}': '{when} ka nuksaan',
  'Fees collected {when}': '{when} ka fees collection',
  '{n} check-ins': '{n} check-ins',
  '1 check-in': '1 check-in',
  'Busiest hour {when}': '{when} sabse busy ghanta',
  'Checked in during the last {minutes} minutes': 'Pichhle {minutes} minute mein check-in kiya',
  'Members who came {when}': '{when} aane wale members',
  'Check-ins {when}': '{when} ke check-ins',
  'Members with a plan on {day}': '{day} ko plan wale members',
  'Renew {name}': '{name} ka renew karo',
  'Open their page': 'Unka page kholo',
  '{amount} · {n} members': '{amount} · {n} members',
  '{amount} · 1 member': '{amount} · 1 member',
  'This week, {when}': 'Is hafte, {when}',
  'Last week, {when}': 'Pichhle hafte, {when}',
  'Send this to my WhatsApp': 'Yeh mere WhatsApp par bhejo',
  'Members with a running plan, by plan': 'Chalte plan wale members, plan ke hisaab se',
  'Members with a running plan, men and women': 'Chalte plan wale members, aadmi aur auratein',
  'Members with a running plan, by batch': 'Chalte plan wale members, batch ke hisaab se',
  '{price} · {count} {unit}': '{price} · {count} {unit}',
  'Your plans and prices': 'Aapke plans aur daam',
  'Enquiries still open': 'Abhi khuli enquiries',
  'Enquiries to call today': 'Aaj call karne wali enquiries',
  '{n} members in personal training': 'Personal training mein {n} members',
  '1 member in personal training': 'Personal training mein 1 member',
  'Personal training running now, by trainer': 'Abhi chal rahi personal training, trainer ke hisaab se',
  'Extend by at least 1 day.': 'Kam se kam 1 din badhao.',
  'Extend by at most {days} days here. For more, open the member’s page.': 'Yahan zyada se zyada {days} din badhao. Usse zyada ke liye member ka page kholo.',
  'Give the diet a name.': 'Diet ko naam do.',
  'Nobody is in this group right now.': 'Is group mein abhi koi nahi hai.',
  'Pick a plan for the money received.': 'Mile paise ke liye plan chuno.',
  'Pick a plan.': 'Plan chuno.',
  'Pick a plan first.': 'Pehle plan chuno.',
  'Tap a plan above, or tap “No plan now” to add them without a plan.': 'Upar ek plan chuno, ya bina plan ke add karne ke liye “Abhi koi plan nahi” dabao.',
  'The amount must be more than ₹0.': 'Amount ₹0 se zyada hona chahiye.',
  // R-1201: a money box of the assistant whose text cannot be read (assistant/plan.ts UNREAD_AMOUNT_WORDS).
  'This amount cannot be read. Type it like 1500 or 1499.50.': 'Yeh amount padha nahi gaya. Aise likho: 1500 ya 1499.50.',
  'The date cannot be in the future.': 'Date aage ki nahi ho sakti.',
  'The date is more than a year ago. Check it.': 'Date ek saal se zyada purani hai. Check karo.',
  'The date looks wrong. Pick it again.': 'Date galat lag rahi hai. Phir se chuno.',
  'The plan has no workout days.': 'Is plan mein koi workout din nahi hai.',
  'The price must be more than ₹0.': 'Daam ₹0 se zyada hona chahiye.',
  'They owe {amount} for this plan. Type that or less.': 'Is plan ke {amount} baaki hain. Utna ya usse kam likho.',
  'This member has no plan to extend.': 'Is member ka badhane ke liye koi plan nahi hai.',
  'This member is not on your list.': 'Yeh member aapki list mein nahi hai.',
  'This member owes nothing. Sell a plan to take money.': 'Is member ka kuch baaki nahi hai. Paise lene ke liye plan becho.',
  'Write the message.': 'Message likho.',
  'Write why (for example: travel, illness, gym closed).': 'Kyon, yeh likho (jaise: safar, bimari, gym band).',
  '{name} already has this mobile number.': '{name} ka yahi mobile number pehle se hai.',
  'Renewals due': 'Renewals baaki',
  'Stopped coming': 'Aana band',
  'New members': 'Naye members',
  'Member card': 'Member card',
  'Busy hours': 'Bheed ke ghante',
  Collections: 'Collection',
  'Check-in QR': 'Check-in QR',
  Reminders: 'Reminders',
  'Add enquiry': 'Enquiry jodo',
  Trainer: 'Trainer',
  Products: 'Products',
  'Member app': 'Member app',
  'Sign-in & data': 'Sign-in aur data',
  'Busy machines': 'Busy machines',
  'Entry machines': 'Entry machines',
  'Pay MettleUp': 'MettleUp ko pay karo',
  Task: 'Kaam',
  // F201 the AI plan writer (R-471) and free credits by plan (R-473)
  'Nobody yet': 'Abhi koi nahi',
  'Nobody called “{name}” is on your members list. You can pick members in the plan before you save it.': '“{name}” naam ka koi member aapki list mein nahi hai. Save karne se pehle aap plan mein members chun sakte hain.',
  Goal: 'Goal',
  Level: 'Level',
  'Days a week': 'Hafte mein din',
  'Muscle gain': 'Muscle badhana',
  'Fat loss': 'Fat kam karna',
  Strength: 'Strength',
  'General fitness': 'General fitness',
  Beginner: 'Beginner',
  Intermediate: 'Intermediate',
  Advanced: 'Advanced',
  'Anything to keep in mind (optional)': 'Kuch dhyan rakhna hai? (zaroori nahi)',
  'Knee pain, no running': 'Ghutne mein dard, running nahi',
  'The AI is writing the plan from your gym’s exercises. This takes up to a minute.': 'AI aapke gym ki exercises se plan likh raha hai. Ismein ek minute tak lagta hai.',
  'Open the plan': 'Plan kholo',
  'Writing…': 'Likh raha hai…',
  'Write it again': 'Phir se likho',
  'Write the plan': 'Plan likho',
  'Writing the plan is free. Saving it uses {n} credits.': 'Plan likhwana free hai. Save karne mein {n} credits lagte hain.',
  'Workout plan by the AI': 'AI ka likha workout plan',
  'Check it, change anything you like, then save. Nothing goes to members before you save.': 'Check karo, jo chahe badlo, phir save karo. Save se pehle members ko kuch nahi jaata.',
  'Save plan · {credits} credits': 'Plan save karo · {credits} credits',
  'The AI wrote a plan that could not be used. Try again.': 'AI ka likha plan kaam ka nahi tha. Phir try karo.',
  '{words} Your credits were given back.': '{words} Aapke credits wapas mil gaye.',
  '{words} Your next try here will not use any more credits.': '{words} Yahan dobara try karne par aur credits nahi lagenge.',
  'Only a plan the AI wrote uses credits.': 'Sirf AI ke likhe plan mein credits lagte hain.',
  'Workout plan saved for {name}. It is in Workout plans.': '{name} ka workout plan save ho gaya. Yeh Workout plans mein hai.',
  'Workout plan saved. It is in Workout plans, ready to send to members.': 'Workout plan save ho gaya. Yeh Workout plans mein hai, members ko bhejne ke liye ready.',
  'Workout plan saved': 'Workout plan save kiya',
  'Your plan gets {n} free credits every month.': 'Aapke plan mein har mahine {n} free credits milte hain.',
  'Yearly plans get free credits every month.': 'Saal wale plans mein har mahine free credits milte hain.',
  // R-522 (owner, 14 Nov 2026): Staff & sign-in -> Add a person: Owner, Staff, Trainer or Other (logic/staffJobs.ts).
  'Add a person': 'Kisi ko jodo',
  Add: 'Jodo',
  'Type their name.': 'Unka naam likho.',
  'What is their job?': 'Inka kaam kya hai?',
  Owner: 'Owner',
  'Staff (front desk)': 'Staff (front desk)',
  Staff: 'Staff',
  'Type the job (for example Manager, Cleaner)': 'Kaam likho (jaise Manager, Cleaner)',
  'Type their job, like Manager or Cleaner.': 'Unka kaam likho, jaise Manager ya Cleaner.',
  'Can do everything, including money totals.': 'Sab kuch kar sakte hain, paison ka total bhi dekhte hain.',
  'Can do everything in every branch, including money totals.': 'Har branch mein sab kuch kar sakte hain, paison ka total bhi dekhte hain.',
  'Adds members, collects fees and checks members in. Never sees money totals.':
    'Members jodte hain, fees lete hain aur check-in karte hain. Paison ka total nahi dekhte.',
  'Works only at this branch: adds members, collects fees and checks members in. Never sees money totals.':
    'Sirf is branch mein kaam: members jodte hain, fees lete hain aur check-in karte hain. Paison ka total nahi dekhte.',
  'Same access as the front desk, plus the workout progress of the members you give them.':
    'Front desk jaisa hi access, aur aap jo members denge unki workout progress bhi dekhte hain.',
  'Same access as the front desk. The job only shows next to their name.':
    'Front desk jaisa hi access. Kaam sirf unke naam ke aage dikhta hai.',
  '{name} added. Now make a sign-in code for them.': '{name} jud gaye. Ab unke liye sign-in code banao.',
  '{name} added with front desk access, but not marked as a trainer yet. Tick Trainer on their row.':
    '{name} front desk access ke saath jud gaye, par abhi trainer nahi bane. Unki line mein Trainer par tick karo.',
  // R-535 / R-537 (14 Nov 2026): Training progress as lines over everything the member shares. Words: owner checks at UAT.
  'How is this worked out?': 'Yeh kaise nikala jaata hai?',
  'Getting stronger': 'Strength badh rahi hai',
  Steady: 'Ek jaisa',
  Dropping: 'Kam ho rahi hai',
  'Not enough data yet': 'Abhi kaafi data nahi',
  'Workouts per week, last 12 weeks': 'Har hafte ke workouts, pichhle 12 hafte',
  '1 workout in 12 weeks': '12 hafton mein 1 workout',
  '{n} workouts in 12 weeks': '12 hafton mein {n} workouts',
  '{name}: strength score {before} → {now} kg': '{name}: strength score {before} → {now} kg',
  '{name}: most reps {before} → {now}': '{name}: sabse zyada reps {before} → {now}',
  'See full progress': 'Poori progress dekho',
  'See full progress of {name}': '{name} ki poori progress dekho',
  'This member is not on your gym’s list yet, so their full progress cannot open.':
    'Yeh member abhi aapke gym ki list mein nahi hai, isliye inki poori progress nahi khulti.',
  'Back to Training progress': 'Wapas Training progress par',
  'Could not read this member’s progress. Check the internet and try again.':
    'Is member ki progress nahi padh paaye. Internet check karke dobara try karo.',
  'Only the owner and this member’s own trainer can see this.': 'Ise sirf owner aur is member ke apne trainer dekh sakte hain.',
  'Open member page': 'Member ka page kholo',
  'Shared from the member’s app: {n} workouts, {from} to {to}.': 'Member ke app se share hua: {n} workouts, {from} se {to} tak.',
  'Shared from the member’s app: 1 workout, {from} to {to}.': 'Member ke app se share hua: 1 workout, {from} se {to} tak.',
  'An older MettleUp app shares at most 30 workouts, so older ones may not be here.':
    'Purana MettleUp app zyada se zyada 30 workouts share karta hai, isliye purane workouts shayad yahan nahi hain.',
  Overall: 'Kul milakar',
  'Overall is “Getting stronger” when more of their main exercises go up than down, and “Dropping” when more go down.':
    'Kul milakar “Strength badh rahi hai” tab, jab unki zyada main exercises upar jaati hain, aur “Kam ho rahi hai” tab, jab zyada neeche jaati hain.',
  'Workouts per week': 'Har hafte ke workouts',
  'No workouts in this time.': 'Is samay mein koi workout nahi.',
  'This week': 'Is hafte',
  'Week of {day}': '{day} wala hafta',
  'Strength score, main exercises': 'Strength score, main exercises',
  'Strength score is the estimated 1-rep max of the day’s heaviest set, in kg. It uses the same maths as the member’s app. So you can fairly compare a heavy set of 5 reps with a lighter set of 10 reps.':
    'Strength score us din ke sabse bhaari set ka andaazit 1-rep max hai, kg mein. Yeh member ke app jaisa hi nikala jaata hai. Isliye 5 reps ka bhaari set aur 10 reps ka halka set barabari se compare hote hain.',
  'Each tag compares the member’s best strength score from the last 6 weeks with the 6 weeks before. It says “Getting stronger” when it is 3% or more higher. It says “Dropping” when it is 3% or more lower. It says “Steady” for anything in between. It says “Not enough data yet” when there are fewer than 3 workouts in those 12 weeks, or none in one half.':
    'Har tag member ke pichhle 6 hafton ke sabse achhe strength score ko usse pehle ke 6 hafton se milata hai. 3% ya zyada upar ho to “Strength badh rahi hai” dikhta hai. 3% ya zyada neeche ho to “Kam ho rahi hai” dikhta hai. Beech mein ho to “Ek jaisa” dikhta hai. Un 12 hafton mein 3 se kam workouts hon, ya ek hisse mein koi workout na mile, to “Abhi kaafi data nahi” dikhta hai.',
  'The member’s app is an older version. The lines show here after they update the MettleUp app.':
    'Member ka app purana version hai. MettleUp app update karne ke baad lines yahan dikhengi.',
  'All workouts': 'Saare workouts',
  'Strength score (kg)': 'Strength score (kg)',
  'Most reps in one set (no weight)': 'Ek set mein sabse zyada reps (bina weight)',
  '{before} before, {now} in the last 6 weeks': 'Pehle {before}, pichhle 6 hafton mein {now}',
  'Only 1 workout with it so far.': 'Abhi tak iske saath sirf 1 workout.',
  'Best: {set} on {day}': 'Sabse achha: {set}, {day} ko',
  '{n} reps': '{n} reps',
  '1 workout': '1 workout',
  '{n} workouts': '{n} workouts',
  '1 exercise': '1 exercise',
  '{n} exercises': '{n} exercises',
  'Show fewer': 'Kam dikhao',
  'Show all {n} workouts': 'Saare {n} workouts dikhao',
  // R-539 (14 Nov 2026): the "Updated ... ago" line with Refresh on Enquiries and Needs you. Words: owner checks at UAT.
  'Updated just now': 'Abhi update hua',
  'Updated {n} s ago': '{n} second pehle update hua',
  'Updated {n} min ago': '{n} minute pehle update hua',
  'Updated over an hour ago': 'Ek ghante se pehle update hua',
  Refresh: 'Refresh',
  'Refreshing…': 'Refresh ho raha hai…',
  'Could not refresh. Check the internet and try again.': 'Refresh nahi hua. Internet check karke phir try karo.',
  'Invited again by {by}, best time to train: {time}': '{by} ne phir se bulaya, train karne ka sahi time: {time}',
  // R-534 (owner, 14 Nov 2026): Training progress sends "Well done" / "How's it going?" in the app, not on WhatsApp.
  'Send: Well done': 'Bhejo: Well done',
  'Send: How’s it going?': 'Bhejo: How’s it going?',
  'Sending…': 'Bhej rahe hain…',
  'Goes to their MettleUp app, with a notification if they allow it.': 'Unke MettleUp app mein jayega, aur notification on hai to phone par bhi dikhega.',
  // R-1392 (not-twice-in-sight)
  'Today, or up to {n} days back.': 'Aaj, ya {n} din pehle tak.',
  'Their MettleUp app sends them this too, if its notifications are on.': 'Unka MettleUp app bhi unhe ye bhejta hai, agar uske notifications on hain.',
  '1 of them also gets a reminder from the MettleUp app, if its notifications are on.': 'Inme se 1 ko MettleUp app bhi reminder bhejta hai, agar uske notifications on hain.',
  '{n} of them also get a reminder from the MettleUp app, if its notifications are on.': 'Inme se {n} ko MettleUp app bhi reminder bhejta hai, agar unke notifications on hain.',
  'Sent. It is in their app now.': 'Bhej diya. Ab yeh unke app mein hai.',
  'Sent to their app. No phone notification this time: your gym already sent 2 messages today.':
    'Unke app mein bhej diya. Is baar phone par notification nahi aayega: aapka gym aaj 2 messages bhej chuka hai.',
  'This member is not on the MettleUp app any more.': 'Yeh member ab MettleUp app par nahi hai.',
  'Only the gym owner can send these from here for now.': 'Abhi yahan se sirf gym owner yeh bhej sakte hain.',
  // R-552 (owner, 14 Nov 2026): a trainer's Member messages page has no feedback and no complaints.
  // R-600 (16 Nov 2026): nor questions a member sent to the owner or another trainer (0096).
  'Feedback and complaints never go to trainers, so they are not shown here. Neither are questions a member sent only to the owner or another trainer.':
    'Feedback aur complaints trainers ko kabhi nahi jaate, isliye yeh yahan nahi dikhte. Jo sawaal member ne sirf owner ya kisi aur trainer ko bheja hai, woh bhi yahan nahi dikhta.',
  // F210 (owner, 14 Nov 2026): a free trial on the "Become a member" link (Settings, and Today's "Joined online").
  'Free trial for new people': 'Naye logon ke liye free trial',
  'People who open your "Become a member" link can try your gym free before they pick a plan. They verify their phone number with WhatsApp, and you see them on Today under "Joined online".':
    'Jo log aapka "Become a member" link kholte hain, woh plan chunne se pehle aapka gym free mein try kar sakte hain. Woh WhatsApp se apna phone number verify karte hain, aur aap unhe Today par "Online join kiya" mein dekhenge.',
  'Free trial length': 'Free trial kitne din ka',
  Off: 'Band',
  'Saved. Free trials are off.': 'Save ho gaya. Free trial band hai.',
  'Saved. New people can try your gym free for 1 day.': 'Save ho gaya. Naye log aapka gym 1 din free mein try kar sakte hain.',
  'Saved. New people can try your gym free for {n} days.': 'Save ho gaya. Naye log aapka gym {n} din free mein try kar sakte hain.',
  'Each mobile number gets one free trial at your gym.': 'Aapke gym mein har mobile number ko ek hi free trial milta hai.',
  'A person on a free trial is not a member yet. They cannot check in with the app or a card, so let them in at the desk until the day shown on Today.':
    'Free trial wala vyakti abhi member nahi hai. Woh app ya card se check in nahi kar sakte, isliye Today par dikhe din tak unhe desk se andar aane do.',
  'People on a free trial may visit until the day shown. Make them members when they join.':
    'Free trial wale log dikhaye gaye din tak aa sakte hain. Jab woh join karein, tab unhe member banao.',
  'Free trial, 1 day · {from}': 'Free trial, 1 din · {from}',
  'Free trial, {n} days · {from} to {to}': 'Free trial, {n} din · {from} se {to} tak',
  'Free trial, 1 day · {from} to {to}': 'Free trial, 1 din · {from} se {to} tak',
  'Let them in until {date} · Nothing paid': '{date} tak andar aane do · Kuch pay nahi kiya',
  'Trial ended on {date} · Not a member yet': 'Trial {date} ko khatam hua · Abhi member nahi hain',
  // R-561 (15 Nov 2026): the line under each setting (logic/settingLines), the bell's groups and payment labels,
  // the alerts card in the bell, and the top bar's short Refresh ages.
  'This name shows in your members’ MettleUp app and on your receipts.':
    'Yeh naam aapke members ki MettleUp app mein aur aapki receipts par dikhta hai.',
  'Members of this branch see this name in their MettleUp app and on its receipts.':
    'Is branch ke members ko yeh naam unki MettleUp app mein aur is branch ki receipts par dikhta hai.',
  // R-950 (DRAFT privacy words, the owner's yes before release): the number also reaches people from the member app.
  'This number is printed on your receipts, can show on your web page, and lets people who are not active members reach you from the MettleUp app.':
    'Yeh number aapki receipts par chhapta hai, aapke web page par dikh sakta hai, aur jo log abhi active member nahi hain, woh MettleUp app se aap tak pahunch sakte hain.',
  'This address shows on your receipts and on your web page.':
    'Yeh address aapki receipts aur aapke web page par dikhta hai.',
  'This number is printed on your receipts, and it lets people who are not on your member list or whose plan has ended reach you from the MettleUp app.':
    'Yeh number aapki receipts par chhapta hai, aur jo log aapki member list mein nahi hain ya jinka plan khatam ho gaya hai, woh MettleUp app se aap tak pahunch sakte hain.',
  // R-950: the gym phone's own WhatsApp switch, the number check (logic/deskPhone.ts) and the setup step's Save.
  'Tick this box to let people message your gym on WhatsApp from the MettleUp app instead of calling.':
    'Is box par tick karein taaki log call ki jagah MettleUp app se aapke gym ko WhatsApp par message kar sakein.',
  'This number is on WhatsApp': 'Yeh number WhatsApp par hai',
  'This number is on WhatsApp (recommended)': 'Yeh number WhatsApp par hai (recommended)',
  Phone: 'Phone',
  Save: 'Save karo',
  'Could not save your gym details.': 'Aapke gym ki details save nahi hui.',
  'Type your gym’s phone number before you tap “Save”.': '“Save” dabane se pehle apne gym ka phone number likho.',
  'The MettleUp app cannot dial this number. Type a 10-digit mobile number, or an 11-digit landline with its 0 and STD code, like 022 2345 6789.':
    'MettleUp app is number par call nahi kar sakti. 10-digit mobile number likho, ya 0 aur STD code ke saath 11-digit landline, jaise 022 2345 6789.',
  'WhatsApp only works with a mobile number. Because this is a landline, people get a Call button in the MettleUp app instead of WhatsApp.':
    'WhatsApp sirf mobile number par chalta hai. Yeh landline hai, isliye logon ko MettleUp app mein WhatsApp ki jagah Call button milega.',
  // R-950 piece D: how a "Joined online" request is paid, on its Enquiries row.
  'Pays at the desk {total}': 'Desk par {total} denge',
  'Paid online {total}': '{total} online pay kiya',
  'Says they paid {total} by UPI (check the bank)': 'Kehte hain {total} UPI se pay kiya (bank check karo)',
  // R-1360: while nobody knows if they paid online, and the question before "Make member".
  '{total} · Checking if they paid online…': '{total} · Online payment check ho raha hai…',
  '{total} · We could not check if they paid online': '{total} · Online payment check nahi ho paya',
  'Did {name} pay online?': 'Kya {name} ne online pay kiya hai?',
  'We could not check. Ask them to show the payment on their phone. If they paid online, do not take the money again.':
    'Hum check nahi kar paaye. Unse phone par payment dikhane ko kaho. Agar online pay kiya hai, to dobara paise mat lo.',
  'We still could not check. Try again in a minute, or look at the payment on their phone.':
    'Abhi bhi check nahi ho paya. Ek minute baad try karo, ya unke phone par payment dekho.',
  '{name} already paid online': '{name} ne online pay kar diya hai',
  '{name} paid online. Approve the request on Today, so that the money gets its receipt.':
    '{name} ne online pay kiya hai. Today par request approve karo, taaki receipt ban jaye.',
  '{name} says they paid by UPI. Look in your bank first. If the money is there, do not take it again.':
    '{name} kehte hain ki UPI se pay kiya. Pehle apna bank dekho. Paisa aa gaya hai to dobara mat lo.',
  '{name} says they paid by UPI. Look in your bank, then tap Approve.': '{name} kehte hain ki UPI se pay kiya. Apna bank dekho, phir Approve dabao.',
  'Open Today': 'Today kholo',
  'Check again': 'Phir se check karo',
  '{name} paid {paid}. The plan is {total}. Approve saves {total} as paid. The other {extra} is not on the receipt: it can be the fee of the payment company.':
    '{name} ne {paid} pay kiya. Plan {total} ka hai. Approve se {total} paid save hoga. Baaki {extra} receipt par nahi hoga: yeh payment company ki fee ho sakti hai.',
  'If you give money back in {name}, also cancel its receipt here. MettleUp does not see money that you give back.':
    '{name} mein paise wapas karo, to yahan uski receipt bhi cancel karo. Wapas kiye paise MettleUp ko nahi dikhte.',
  'This address shows on your receipts.':
    'Yeh address aapki receipts par dikhta hai.',
  'Fee reminders, renewal messages and receipts show this UPI ID with a link that opens the member’s UPI app with the amount already filled in.':
    'Fee reminders, renewal messages aur receipts mein yeh UPI ID ek link ke saath dikhti hai, jo member ki UPI app ko amount bhar kar kholta hai.',
  'Tick this box to show members a Pay now button in the MettleUp app for what they owe, or leave it unticked so that they pay at the desk.':
    'Is box par tick karein taaki members ko MettleUp app mein baaki paison ke liye Pay now button dikhe, ya tick na karein taaki woh desk par pay karein.',
  'Tick this box to let people who join with your join link pay for their plan online, or leave it unticked so that they pay at the desk.':
    'Is box par tick karein taaki aapke join link se judne wale log apna plan online pay kar sakein, ya tick na karein taaki woh desk par pay karein.',
  'This name shows at the top of the All branches screen, but members still see each branch’s own name.':
    'Yeh naam All branches screen ke upar dikhta hai, par members ko har branch ka apna naam hi dikhta hai.',
  'Your members’ MettleUp app uses this colour for its buttons, highlights and charts.':
    'Aapke members ki MettleUp app yeh rang apne buttons, highlights aur charts ke liye use karti hai.',
  'Your members’ MettleUp app uses this dark colour for its pages and makes the cards a little lighter.':
    'Aapke members ki MettleUp app yeh dark rang apne pages ke liye use karti hai, aur cards ko thoda halka banati hai.',
  'Tick this box to show members one tip on the Gym tab of their app, for example “Leg day is quieter on Tuesday”.':
    'Is box par tick karein taaki members ko unki app ke Gym tab par ek tip dikhe, jaise “Leg day is quieter on Tuesday”.',
  'Tick this box to stop the paid features {n} days after a member’s plan ends until they renew, while their workouts are always kept.':
    'Is box par tick karein taaki member ka plan khatam hone ke {n} din baad paid features renew hone tak band rahein; unke workouts hamesha save rehte hain.',
  'Type how many free days a member gets, with one tap from you, for each friend who joins through their invite link, or leave it empty to give none.':
    'Likhein ki member ke invite link se judne wale har dost ke liye us member ko kitne free din milenge (aap unhe ek tap se dete hain), ya koi din na dene ke liye ise khali chhodein.',
  'Type up to 120 letters here to tell members something they should know about your gym timings.':
    'Yahan 120 letters tak likhein, taaki members ko aapke gym timings ke baare mein zaroori baat pata chale.',
  'This is your web page’s address, made from your gym’s name and area, and you can change it until the page is published.':
    'Yeh aapke web page ka address hai, jo aapke gym ke naam aur area se bana hai, aur page publish hone tak aap ise badal sakte hain.',
  'Paste your gym’s Google Maps link here by tapping Share and then Copy link in Maps, so that visitors find the right place.':
    'Maps mein Share aur phir Copy link tap karke apne gym ka Google Maps link yahan paste karein, taaki log sahi jagah pahunchein.',
  'Tick this box to let people message your gym on WhatsApp from your web page.':
    'Is box par tick karein taaki log aapke web page se aapke gym ko WhatsApp par message kar sakein.',
  'Tick this box to let anyone with the link see your web page, and untick it at any time to hide the page.':
    'Is box par tick karein taaki link wala koi bhi aapka web page dekh sake, aur page chhupane ke liye kabhi bhi tick hata dein.',
  'Tick this box so that Google may show your web page in search results, or leave it unticked so that only people with the link find it.':
    'Is box par tick karein taaki Google aapka web page search results mein dikha sake, ya tick na karein taaki sirf link wale log hi ise dhoondh sakein.',
  'You find this number on the machine under Menu > System Info > Serial Number.':
    'Yeh number machine par Menu > System Info > Serial Number mein milta hai.',
  'From MettleUp':
    'MettleUp ki taraf se',
  'Notifications':
    'Notifications',
  'Payment':
    'Payment',
  'Paid':
    'Pay ho gaya',
  'Check this payment':
    'Yeh payment check karein',
  'Payment problem':
    'Payment mein dikkat',
  now:
    'abhi',
  '{n} s':
    '{n} s',
  '{n} min':
    '{n} min',
  '1 h+':
    '1 h+',
  'Turn on alerts':
    'Alerts chalu karein',
  'Get a notice on this phone or computer when a member needs you, even when the admin app is closed.':
    'Jab kisi member ko aapki zaroorat pade, toh admin app band hone par bhi is phone ya computer par notice paayein.',
  'If you close this card, you can still turn alerts on in Settings.':
    'Yeh card band karne ke baad bhi aap Settings mein alerts chalu kar sakte hain.',
  'Close this card':
    'Yeh card band karein',
  'Alerts are on for this device.':
    'Is device par alerts chalu hain.',
  'Alerts could not be turned on. Check the internet and try again.':
    'Alerts chalu nahi ho paaye. Internet check karke dobara koshish karein.',
  'Alerts are blocked in this browser. Allow notifications for this site in the browser settings, then come back here.':
    'Is browser mein alerts block hain. Browser settings mein is site ke liye notifications allow karein, phir yahan wapas aayein.',
  'This browser cannot show alerts when the admin app is closed. Use Chrome, Edge or Firefox.':
    'Admin app band hone par yeh browser alerts nahi dikha sakta. Chrome, Edge ya Firefox use karein.',
  'On an iPhone or iPad, first add the admin app to your Home Screen (Share, then Add to Home Screen). Open it from there and turn alerts on.':
    'iPhone ya iPad par pehle admin app ko Home Screen par jodein (Share, phir Add to Home Screen). Phir wahan se kholkar alerts chalu karein.',
  'Alerts are not ready yet. Try again later.':
    'Alerts abhi taiyaar nahi hain. Thodi der baad koshish karein.',
  // ── The bell (R-604; your read-aloud yes, 16 Nov 2026) ──
  'Nothing is waiting for you. New messages and requests from your members will show here.':
    'Abhi aapke liye kuch baaki nahi hai. Members ke naye messages aur requests yahan dikhenge.',
  'Removed from your list.': 'Aapki list se hata diya.',
  Opened: 'Khol liya',
  Seen: 'Dekh liya',
  'Removed · Not done yet': 'Hataya · Abhi hua nahi',
  'Not opened': 'Khola nahi gaya',
  // R-1003 G5 (12 Dec 2026): the card that still counts in the bell number (R-1007: now the bell's groups).
  'Waiting for you': 'Aapke liye baaki',
  // R-1007 (12 Dec 2026): the bell's groups (Design A) and each job's one verb.
  'Do now': 'Abhi karo',
  'Do today': 'Aaj karo',
  'For your info': 'Aapki jaankari ke liye',
  'See request': 'Request dekho',
  // R-1124: Today's small card about a request opened from the bell (logic/openRequest.ts REQUEST_WORDS).
  'Opening the request…': 'Request khul rahi hai…',
  'This request is already finished.': 'Yeh request pehle hi poori ho chuki hai.',
  '{name}’s request is already finished.': '{name} ki request pehle hi poori ho chuki hai.',
  'We could not find this request. It may be old, or from another branch. Look for the person in Enquiries.':
    'Yeh request nahi mili. Shayad yeh purani hai, ya kisi aur branch ki hai. Is vyakti ko Enquiries mein dhoondo.',
  'We could not load your requests. Check your internet, then tap "Try again".':
    'Aapki requests load nahi hui. Internet check karo, phir "Phir se try karo" dabao.',
  'You have no internet, so we cannot open this request. Connect to the internet, then tap "Try again".':
    'Internet nahi hai, isliye yeh request nahi khul sakti. Internet se judo, phir "Phir se try karo" dabao.',
  'Open Enquiries': 'Enquiries kholo',
  Reply: 'Jawab do',
  Review: 'Review karo',
  'Confirm number': 'Number confirm karo',
  'Fees were due on {day}. Open Dues on Money to see who still has to pay.': '{day} ko fees due thi. Kaun abhi baaki hai, Money ke Dues mein dekho.',
  'Check staff': 'Staff check karo',
  'See why': 'Kyun, dekho',
  'See order': 'Order dekho',
  'Open enquiry': 'Enquiry kholo',
  '{verb}: {line}': '{verb}: {line}',
  'Done by {name}': '{name} ne kiya',
  // Code review 4 (30 Nov 2026): which time a History line shows.
  'Done {when}': 'Kiya gaya: {when}',
  'Opened {when}': 'Khola gaya: {when}',
  'Removed {when}': 'Hataya gaya: {when}',
  'Seen {when}': 'Dekha gaya: {when}',
  'Came in {when}': 'Aaya: {when}',
  'What was done, opened or removed in the last 7 days, and older news you did not open. Tap a line to open it.':
    'Pichhle 7 din mein jo ho gaya, khola gaya ya hataya gaya, aur purani khabar jo aapne kholi nahi. Kholne ke liye line par tap karein.',
  // R-687 G5 round 4: what happened, under a finished History line.
  'They became a member.': 'Woh member ban gaye.',
  'They were added to Members. No membership has been sold yet.': 'Unhe Members mein jod diya gaya. Abhi tak koi membership nahi bechi gayi.',
  'They were already in Members. No new membership has been sold yet.': 'Woh pehle se Members mein the. Abhi tak koi nayi membership nahi bechi gayi.',
  'They are in Members now.': 'Woh ab Members mein hain.',
  'They were marked not interested.': 'Unhe interested nahi mark kiya gaya.',
  'The desk could not find their membership.': 'Desk ko unki membership nahi mili.',
  'Their next call was moved to a later day.': 'Unki agli call aage ke din par rakhi gayi.',
  'The chat was marked done.': 'Chat ko done mark kiya gaya.',
  'The desk confirmed it is their number.': 'Desk ne pakka kiya ki yeh unka number hai.',
  'The desk said it is not their number.': 'Desk ne kaha ki yeh unka number nahi hai.',
  'The desk answered this number.': 'Desk ne is number ka faisla kar diya.',
  'Their request was answered.': 'Unki request ka jawab diya gaya.',
  'The request was taken back or deleted.': 'Request wapas le li gayi ya delete kar di gayi.',
  'Their question was answered.': 'Unke sawaal ka jawab diya gaya.',
  'They took their question back.': 'Unhone apna sawaal wapas le liya.',
  'The gym replied.': 'Gym ne jawab diya.',
  'The conversation was marked done.': 'Baatcheet ko done mark kiya gaya.',
  'The enquiry was deleted.': 'Enquiry delete kar di gayi.',
  'The number was removed.': 'Number hata diya gaya.',
  'The question was closed or removed.': 'Sawaal band ho gaya ya hata diya gaya.',
  'The conversation was removed.': 'Baatcheet hata di gayi.',
  'Nothing here yet. What you finish or remove shows here for 7 days.':
    'Abhi yahan kuch nahi. Jo aap poora karenge ya hatayenge, woh 7 din yahan dikhega.',
  'Remove from your list: {line}': 'Apni list se hatayein: {line}',
  // R-779: app-only people on the member list.
  'Only in the app': 'Sirf app mein',
  'Not on your list yet. Tap to add them.': 'Abhi aapki list mein nahi. Add karne ke liye tap karein.',
  'Number not confirmed': 'Number confirm nahi hua',
  'Joined {when}': 'Join kiya {when}',
  // R-915 "Remove test member" (5 Dec 2026, English approved with the board; words: owner checks at UAT).
  'Remove test member': 'Test member hatao',
  'These buttons only show on your test gym.': 'Ye buttons sirf aapke test gym par dikhte hain.',
  'Remove {name} completely?': '{name} ko poori tarah hatana hai?',
  'This removes {name} from this gym and deletes everything about them here: memberships, payments and receipts, check-ins, enquiries, app link, messages, shop orders and alerts.':
    '{name} is gym se hat jayenge aur yahan unki saari jaankari mit jayegi: memberships, payments aur receipts, check-ins, enquiries, app link, messages, shop orders aur alerts.',
  'You cannot undo this.': 'Yeh wapas nahi ho sakta.',
  'Their workouts stay in their own MettleUp app, and they can join again as a new member with your gym code.':
    'Unke workouts unki apni MettleUp app mein rahenge, aur woh aapke gym code se naye member ki tarah phir se join kar sakte hain.',
  'Only {name} is removed, not the other person with the number ending {last4}.':
    'Sirf {name} hatenge, {last4} par khatam hone wale number wala doosra member nahi.',
  'This is the {name} with the number ending {last4}.': 'Yeh woh {name} hain jinka number {last4} par khatam hota hai.',
  'Only this {name} is removed, not the other {name}.': 'Sirf yeh {name} hatenge, doosre {name} nahi.',
  'Keep member': 'Member rakho',
  'Remove member': 'Member hatao',
  'Removing…': 'Hata rahe hain…',
  'You removed {name} and everything your gym had about them. Their MettleUp app account and workouts stay, and they can join your gym again as a new member with your gym code.':
    'Aapne {name} aur unki saari gym jaankari hata di. Unka MettleUp app account aur workouts rahenge, aur woh aapke gym code se naye member ki tarah phir se join kar sakte hain.',
  'We could not remove {name}. Check your internet connection and try again.':
    '{name} ko hata nahi paaye. Apna internet check karke phir try karein.',
  'You can only remove a member completely on a test gym. On a real gym, use "Archive member" to hide them while keeping their details.':
    'Member ko poori tarah sirf test gym par hata sakte hain. Asli gym par "Archive member" use karein: woh list se chhup jayenge aur unki jaankari bachi rahegi.',
  'Only the gym owner can remove a test member. Ask the owner to sign in and try again.':
    'Test member sirf gym owner hata sakte hain. Owner se sign in karke phir try karne ko kahein.',
  'Some edits for {name} on this computer are still saving to the internet. Wait a moment for them to finish saving, then try again.':
    '{name} ke kuch badlav is computer se abhi internet par save ho rahe hain. Thoda rukiye, save hone ke baad phir try karein.',
  // F476 the lock and the result pop-up (words: openspec/changes/join-answer-fixes/design.md D4).
  '{name} does not use one of your test numbers, so they may be a real member. We did not delete anything. To test as a new member, join with one of your own test numbers.':
    '{name} aapke test numbers mein se koi number use nahi karte, isliye woh asli member ho sakte hain. Humne kuch delete nahi kiya. Naye member ki tarah test karne ke liye apne test number se join karein.',
  '{name} has no phone number, so we cannot tell if they are a test person or a real member. Nothing is deleted yet. If you go on, their MettleUp account and their records at this gym are deleted for good. To go on, type REMOVE.':
    '{name} ka phone number nahi hai, isliye hum nahi bata sakte ki woh test person hain ya asli member. Abhi kuch delete nahi hua hai. Aage badhne par unka MettleUp account aur is gym ke unke records hamesha ke liye delete kar diye jayenge. Aage badhne ke liye REMOVE type karein.',
  '{name} does not use one of your test numbers, so they may be a real member. If you remove them, their payments, receipts and visits at this gym are deleted for good. To keep their records, use "Archive member" instead. To remove them, type REMOVE.':
    '{name} aapke test numbers mein se koi number use nahi karte, isliye woh asli member ho sakte hain. Remove karne par is gym mein unke payments, receipts aur visits hamesha ke liye delete kar diye jayenge. Record rakhne ke liye "Archive member" use karein. Remove karne ke liye REMOVE type karein.',
  'Type REMOVE': 'REMOVE type karein',
  'You removed {name}': 'Aapne {name} ko remove kar diya',
  // F395 "Start as a new member" (17 Dec 2026; words: openspec/changes/start-as-new-member/design.md E7).
  'Start as a new member': 'Naye member ki tarah shuru karein',
  'Start {name} again as a new member?': '{name} ko naye member ki tarah dobara shuru karein?',
  'This removes {name} from this gym and deletes everything about them here, the same as "Remove test member". It also deletes their MettleUp app account and the workouts saved in it.':
    '{name} is gym se hat jayenge aur yahan unki saari jaankari mit jayegi, bilkul "Test member hatao" ki tarah. Unka MettleUp app account aur usme save workouts bhi mit jayenge.',
  'We keep an app account that is also used at a real gym, by gym staff, by another gym member or for MettleUp Plus. We tell you if that happens.':
    'Jo app account kisi asli gym mein, gym staff ke liye, kisi aur gym member ke liye ya MettleUp Plus ke liye bhi use hota hai, use hum rakhte hain. Aisa hone par hum aapko batayenge.',
  'Start as new': 'Naye sire se shuru karein',
  'Starting again…': 'Dobara shuru ho raha hai…',
  "To clear the app on an Android phone, press and hold the app's icon, tap \"App info\", then \"Storage\", then \"Clear storage\" (some phones say \"Clear data\"). On an iPhone, delete the app and install it again.":
    'Android phone par app clear karne ke liye app ke icon ko dabakar rakhein, "App info" dabayein, phir "Storage", phir "Clear storage" (kuch phones par "Clear data"). iPhone par app delete karke dobara install karein.',
  '{name} can start again as a new member. We deleted their MettleUp app account. Now clear the app on their phone.':
    '{name} ab naye member ki tarah shuru kar sakte hain. Humne unka MettleUp app account delete kar diya. Ab unke phone par app clear karein.',
  'You removed {name} from this gym. We kept their MettleUp app account, because it {reason}. To test as a new member on that phone, clear the app and sign in with a different account.':
    'Aapne {name} ko is gym se hata diya. Unka MettleUp app account rakha gaya, kyunki wo {reason}. Us phone par naye member ki tarah test karne ke liye app clear karein aur kisi doosre account se sign in karein.',
  'You removed {name} from this gym and deleted {count} of their MettleUp app accounts. We kept another one, because it {reason}. To test as a new member on that phone, clear the app and sign in with a different account.':
    'Aapne {name} ko is gym se hata diya aur unke {count} MettleUp app account delete kar diye. Ek aur account rakha gaya, kyunki wo {reason}. Us phone par naye member ki tarah test karne ke liye app clear karein aur kisi doosre account se sign in karein.',
  'You removed {name} from this gym. We could not find a MettleUp app account to delete from here. If they used the app on a test phone, open it there. Go to the "Profile" tab, tap "Settings" (the gear at the top right), tap "Erase or start over" under "Your data", tap "Erase all data" and choose "Delete my account".':
    'Aapne {name} ko is gym se hata diya. Hum yahan se delete karne ke liye koi MettleUp app account nahi dhoondh paaye. Agar unhone test phone par app use kiya tha, to wahan app kholein. "Profile" tab par jaayein, "Settings" dabayein (upar daayein gear), "Your data" ke neeche "Erase or start over" dabayein, "Erase all data" dabayein aur "Delete my account" chunein.',
  'is also used by gym staff': 'gym staff ke liye bhi use hota hai',
  'was used for MettleUp Plus': 'MettleUp Plus ke liye use hua tha',
  'is also used at a real gym': 'kisi asli gym mein bhi use hota hai',
  'is also used by another gym member': 'kisi aur gym member ke liye bhi use hota hai',
  'was made before they joined this gym': 'is gym ko join karne se pehle bana tha',
  // R-916: an app member with no confirmed number, added from their row and shown as one person (5 Dec 2026).
  'Could not save. Check the internet and try again.': 'Save nahi hua. Internet check karke phir try karein.',
  'Is this the {name} on your list?': 'Kya yeh aapki list wale {name} hain?',
  'The person on your list has the mobile number {phone}. Check with them at the desk before you tap “Yes, same person”.':
    'Aapki list wale member ka mobile number {phone} hai. “Yes, same person” tap karne se pehle desk par unse confirm karein.',
  'This person confirmed {app} in their app, but your list has {list} for that name. Ask them at the desk which number is theirs.':
    'Inhone app mein {app} confirm kiya hai, lekin aapki list mein is naam ke saath {list} hai. Desk par poochhein ki unka number kaunsa hai.',
  '{name} now shows as one person in your member list. Their plan shows in their MettleUp app after they confirm their number at the desk.':
    '{name} ab aapki member list mein ek hi member dikhenge. Desk par number confirm hone ke baad unka plan unki MettleUp app mein dikhega.',
  'Yes, same person': 'Haan, yahi hain',
  'Use the app’s number': 'App wala number lagayein',
  'Not the same person': 'Yeh woh nahi hain',
  'Number not confirmed in the app': 'App mein number confirm nahi hua',
  'Two members on your list share this mobile number, so the phone app cannot tell which one they are. Check them in at the desk.':
    'Aapki list ke do members ka ek hi mobile number hai, isliye phone app nahi bata sakta ki yeh kaun hain. Unhe desk par check in karein.',
  '{name}’s plan will show in their MettleUp app only after they confirm this mobile number. To do this now, ask them to scan your gym’s check-in QR code in their app and type this number. Then tap “Yes, it’s theirs” under “Numbers to confirm”.':
    '{name} ka plan unki MettleUp app mein tabhi dikhega jab woh yeh mobile number confirm karenge. Abhi karne ke liye, unse app mein aapke gym ka check-in QR code scan karke yeh number type karne ko kahein. Phir “Numbers to confirm” mein “Yes, it’s theirs” tap karein.',
  'Remind on WhatsApp': 'WhatsApp par yaad dilayein',
  'Not the same person? Separate them': 'Yeh woh nahi hain? Alag karein',
  'Separate {name} from the app entry?': '{name} ko app entry se alag karna hai?',
  'If you tap “Separate”, Members shows them as two rows again: one for this member on your list, and one for the app entry under “Only in the app”.':
    'Agar aap “Separate” par tap karein, to Members mein yeh phir se do rows mein dikhenge: ek aapki list ka yeh member, aur ek “Only in the app” mein app entry.',
  'Keep': 'Rakhein',
  'Separate': 'Alag karein',
  'Someone named {name} is already on your list.': '{name} naam ke member pehle se aapki list mein hain.',
  'Their number on your list is {phone}. If this is the same person, open their page instead of adding them again.':
    'Aapki list mein unka number {phone} hai. Agar yeh wahi hain, to dobara add karne ke bajaye unka page kholein.',
  'Add as a new person': 'Naye member ki tarah add karein',
  '{name} joined in the MettleUp app but has not confirmed their mobile number. Ask them for their number and type it here. When you save, they show as one person in your member list.':
    '{name} ne MettleUp app mein join kiya hai, lekin apna mobile number confirm nahi kiya. Unse number poochhkar yahan type karein. Save karne par woh aapki member list mein ek hi member dikhenge.',
  // R-978 (admin onboarding v2): the one member form, Decline and Went to.
  'Membership request': 'Membership request',
  'Person': 'Member ki details',
  'More details': 'Aur details',
  'Date of birth, email, address, emergency contact, batch, photo, notes': 'Janam tithi, email, pata, emergency contact, batch, photo, notes',
  'No plan now': 'Abhi koi plan nahi',
  'They join with no plan. You can sell one later from their page.': 'Yeh bina plan ke judenge. Plan baad mein unke page se bech sakte hain.',
  'Pick a plan': 'Plan chunein',
  'This number is verified with WhatsApp.': 'Yeh number WhatsApp se verify ho chuka hai.',
  'This number is already on your list': 'Yeh number pehle se aapki list mein hai',
  '{phone} belongs to {name}. Families often share one phone.': '{phone} {name} ka number hai. Aksar parivaar ek hi phone share karte hain.',
  '{phone} belongs to {name}, who is archived, so they are hidden from the list. Families often share one phone.': '{phone} {name} ka number hai. Woh archived hain, isliye list mein nahi dikhte. Aksar parivaar ek hi phone share karte hain.',
  'Is the person in front of you {name}?': 'Kya aapke saamne {name} hi hain?',
  'Yes, this is {name}': 'Haan, yeh {name} hain',
  'No, this is someone else': 'Nahin, yeh koi aur hain',
  'Add a plan to {name}’s account?': '{name} ke account mein plan jodein?',
  'The plan and payment you add next go on {name}’s account ({phone}). No new member is made.': 'Aage jo plan aur payment aap jodenge, woh {name} ke account ({phone}) mein jayega. Koi naya member nahi banega.',
  'Add plan to {name}': '{name} ke account mein plan jodein',
  'Go back': 'Wapas jaayein',
  'Active till {day}': '{day} tak active',
  'Ask them for their own mobile number and type it here. Two members cannot share one number yet.': 'Unse unka apna mobile number poochhkar yahan type karein. Abhi do members ek number share nahi kar sakte.',
  'The plan goes on {name}’s page. No second member is made, and their name is not changed.': 'Plan {name} ke page par jayega. Doosra member nahi banega, aur unka naam nahi badlega.',
  '{name} is saved, but the plan was not. Check the plan and press the button again.': '{name} save ho gaye, lekin plan save nahi hua. Plan check karke button phir se dabayein.',
  '{name} is saved. The internet dropped while we saved the plan and the payment. They are kept on this device and sent when the internet is back. Do not take the money again. You can close this form.':
    '{name} ka naam save ho gaya. Plan aur payment save karte waqt internet chala gaya. Dono is device par rakhe hain aur internet aate hi chale jayenge. Paise dobara mat lijiye. Aap yeh form band kar sakte hain.',
  '{name} is on the member list already. Keep this page open: their request closes by itself when the internet is back.':
    '{name} member list mein aa chuke hain. Yeh page khula rakhiye: internet aate hi unki request apne aap band ho jayegi.',
  // R-1189: who asked, above the first step of an "Ask the desk to add me" form.
  '{name} asked your gym to add them as a member. Their number is verified with WhatsApp.':
    '{name} ne aapke gym se kaha hai ki unhe member bana lijiye. Unka number WhatsApp se verify ho chuka hai.',
  'This person asked your gym to add them as a member. Their number is verified with WhatsApp.':
    'Is person ne aapke gym se kaha hai ki unhe member bana lijiye. Unka number WhatsApp se verify ho chuka hai.',
  '{name} asked to become a member.': '{name} ne member banne ke liye kaha hai.',
  '{name} asked to become a member and paid online.': '{name} ne member banne ke liye kaha hai aur online pay kar diya hai.',
  '{name} asked to become a member. They have not paid yet.': '{name} ne member banne ke liye kaha hai. Abhi pay nahi kiya hai.',
  'Approve, {due} still due': 'Approve karein, {due} abhi baaki',
  'Approve and make member': 'Approve karke member banayein',
  'Add member, {due} still due': 'Member jodo, {due} abhi baaki',
  'Add member and take {amount}': 'Member jodo aur {amount} lo',
  'Went to': 'Gaya',
  'Not shown to the member': 'Member ko nahi dikhta',
  'Already a member here': 'Pehle se yahan member hain',
  'Changed their mind or chose another gym': 'Mann badal gaya ya doosra gym chuna',
  'Not a real request': 'Asli request nahi hai',
  'Decline': 'Mana karein',
  'Decline {name}’s request?': '{name} ki request mana karni hai?',
  '{name} gets a kind message. Your reason and note stay inside your team.': '{name} ko ek achha message milega. Aapka reason aur note sirf aapki team ke paas rahega.',
  'Reason': 'Reason',
  'Note for your team (optional)': 'Aapki team ke liye note (optional)',
  'Anything to remember about this request': 'Is request ke baare mein yaad rakhne wali baat',
  '{name} has paid {amount}. Declining does not give the money back. Give it back from your payment app first.': '{name} ne {amount} pay kiye hain. Mana karne se paise wapas nahi jaate. Pehle apne payment app se paise wapas karein.',
  'I gave {amount} back to {name}': 'Maine {name} ko {amount} wapas de diye',
  'Keep request': 'Request rakhein',
  'Yes, decline': 'Haan, mana karein',
  '{name}’s request is declined': '{name} ki request mana ho gayi',
  '{amount} given back': '{amount} wapas diye',
  '{name} sees only this:': '{name} ko sirf yeh dikhega:',
  'Back to requests': 'Requests par wapas',
  'Tell {name} on WhatsApp': '{name} ko WhatsApp par batayein',
  'Another desk already approved or declined this request.': 'Kisi aur desk ne yeh request pehle hi approve ya mana kar di hai.',
  'This request was declined at another desk.': 'Yeh request kisi aur desk par mana ho chuki hai.',
  '{name} has just paid online. Check the payment before you decline.': '{name} ne abhi online pay kiya hai. Mana karne se pehle payment check karein.',
  'Declined': 'Mana kiya',
  'Declined: {reason}': 'Mana kiya: {reason}',
  'I see {amount} in our UPI app': 'Hamare UPI app mein {amount} dikh rahe hain',
  'Tick "I see {amount} in our UPI app" once the money shows.': 'Paise dikhne ke baad "Hamare UPI app mein {amount} dikh rahe hain" tick karein.',
  'Waiting for UPI': 'UPI ka intezaar',
  '{amount} given back before declining': 'Mana karne se pehle {amount} wapas diye',
  'Decline {name}’s request': '{name} ki request mana karein',
  // R-1369 (done another way)
  'Already on your list: {name}. {plan} until {day}.': 'Aapki list mein pehle se hai: {name}. {plan}, {day} tak.',
  'Already on your list: {name}. No plan now.': 'Aapki list mein pehle se hai: {name}. Abhi koi plan nahi hai.',
  'This number is on your list: {name}. {plan} until {day}.': 'Yeh number aapki list mein hai: {name}. {plan}, {day} tak.',
  'This number is on your list: {name}. No plan now.': 'Yeh number aapki list mein hai: {name}. Abhi koi plan nahi hai.',
  'The request of {name} is closed.': '{name} ki request band ho gayi.',
  'Close the request': 'Request band karein',
  'Close the request of {name}': '{name} ki request band karein',
  'Is {name} the same person as {member} on your list? Then tap OK. The request closes. No plan and no payment is added.':
    'Kya {name} aur aapki list ke {member} ek hi insaan hain? Haan to OK dabaiye. Request band ho jayegi. Koi plan ya payment nahi judega.',
  '{prize} given by hand.': '{prize} haath se diye gaye.',
  'Mark as given': 'De diya, mark karein',
  'Marked as given.': 'De diya, mark ho gaya.',
  'The mark is taken back.': 'Mark hata diya.',
  Undo: 'Wapas lein',
  'Take the mark back? {name} keeps the days that you gave by hand.': 'Mark hatana hai? Aapne haath se jo din diye, woh {name} ke paas rahenge.',
  'Paid online': 'Online pay kiya',
  'Already paid online': 'Pehle hi online pay kiya',
  'Check that {amount} shows in your bank or UPI app, then approve.': 'Check karein ki {amount} aapke bank ya UPI app mein dikh raha hai, phir approve karein.',
  'They say they paid {amount} by UPI. Check that it shows in your bank or UPI app, then approve.': 'Woh kehte hain ki {amount} UPI se pay kiye. Check karein ki yeh aapke bank ya UPI app mein dikh raha hai, phir approve karein.',
  'This online payment was a test, so no money came in. Press "Approve and make member" first, then take {amount} from them at the desk.': 'Yeh online payment sirf test tha, isliye paise nahi aaye. Pehle "Approve and make member" dabayein, phir desk par unse {amount} lijiye.',
  'test payment': 'test payment',
  'The person chose this plan online, and you cannot change it here.': 'Yeh plan unhone online chuna hai. Aap ise yahan nahi badal sakte.',
  'Total to pay': 'Kul dena hai',
  '+ {fee} joining fee': '+ {fee} joining fee',
  'Paid in full': 'Poora pay ho gaya',
  'Nothing due': 'Kuch baaki nahi',
  'This plan is paid in full': 'Is plan ka poora pay ho gaya',
  'Still due on this plan': 'Is plan par abhi baaki',
  'Still due on their other plans': 'Unke doosre plans par abhi baaki',
  // R-1203: money owed on an old plan, in a renewal request, the renew form and the assistant's renew card.
  'Still due on {plan}': '{plan} par abhi baaki',
  'They still owe {amount} on {plan}.': '{plan} par unke {amount} abhi baaki hain.',
  'They still owe {amount} on {n} other plans.': '{n} doosre plans par unke {amount} abhi baaki hain.',
  '{plan} (from {day})': '{plan} ({day} se)',
  '(not part of this payment)': '(is payment mein shamil nahi)',
  'Booked, not started': 'Book hua, shuru nahi hua',
  'To take this money, save this plan first. Then tap "Collect payment" on their page.':
    'Yeh paisa lene ke liye pehle yeh plan save karein. Phir unke page par "Collect payment" dabayein.',
  'Goes to {upi}. Saved with this payment for the desk.': '{upi} par jayega. Desk ke liye is payment ke saath save hota hai.',
  'Nothing was saved.': 'Kuch save nahi hua.',
  'Checking…': 'Check ho raha hai…',
  'Yes, save': 'Haan, save karein',
  'Could not save that.': 'Yeh save nahi ho saka.',
  'Plan price': 'Plan ki keemat',
  'Discount (optional)': 'Discount (optional)',
  'Still due': 'Abhi baaki',
  // R-978 ask A and B (10 Dec 2026): the same "done" note for every way in, and the boxes that open on a tap.
  '{name} is a member now.': '{name} ab member hain.',
  'Receipt {no}, {amount}.': 'Receipt {no}, {amount}.',
  '{amount} is still due.': '{amount} abhi baaki hai.',
  '{name} is on your list. No plan yet: sell one from this page.': '{name} aapki list mein hain. Abhi koi plan nahi: is page se plan bechiye.',
  'Open receipt': 'Receipt kholiye',
  'Send receipt on WhatsApp': 'Receipt WhatsApp par bhejiye',
  'Change joining fee': 'Joining fee badliye',
  'Change date': 'Tareekh badliye',
  'Payment reference (optional)': 'Payment reference (optional)',
  'UPI or card ref': 'UPI ya card ref',
  'Notes about this plan (optional)': 'Is plan ke notes (optional)',
  // R-978 redesign: the step-by-step member form.
  'As it should show on the list and the receipt.': 'Jaise list aur receipt par dikhna chahiye.',
  'Back': 'Peeche',
  'Bill': 'Bill',
  'Change {part}': '{part} badliye',
  'Check': 'Check',
  'Check and save': 'Check karke save kariye',
  // R-1189: a tap on an alert while a form is open (ui/alertTaps.ts).
  'A form is open on this page. Open the alert now? What you typed in the form will be lost.':
    'Is page par ek form khula hai. Alert abhi kholna hai? Form mein jo likha hai woh mit jayega.',
  'Comes with a pass: {company}': 'Pass ke saath aate hain: {company}',
  'Discount': 'Discount',
  'Full {amount}': 'Poora {amount}',
  'Give a discount': 'Discount dijiye',
  'How much did they pay now?': 'Abhi kitna diya?',
  'Joining fee': 'Joining fee',
  'More details (optional)': 'Aur jaankari (optional)',
  'Next: {step}': 'Aage: {step}',
  'No plan now, so nothing to pay.': 'Abhi koi plan nahi, isliye kuch dena nahi hai.',
  'Nothing paid now': 'Abhi kuch nahi diya',
  'Number': 'Number',
  'Paid online. The plan and the amount are as they paid.': 'Online pay kiya. Plan aur rakam wahi hain jo unhone pay kiye.',
  'Paid {amount}, still due': '{amount} mila, abhi baaki',
  'Pick a plan to see the bill.': 'Bill dekhne ke liye plan chuniye.',
  'Plan and payment as they paid online': 'Plan aur payment, jaise online pay kiya',
  'Step {n} of {total}': 'Step {n} / {total}',
  'Steps': 'Steps',
  'Tap Change to fix anything.': 'Kuch theek karna ho to Badlo dabaiye.',
  'Tap one.': 'Ek chuniye.',
  'Total to pay is': 'Kul dena hai',
  'We use it to find them, and to send WhatsApp messages.': 'Isse unhe dhoondhte hain, aur WhatsApp message bhejte hain.',
  'What is their mobile number?': 'Unka mobile number kya hai?',
  'What is their name?': 'Unka naam kya hai?',
  'Which plan do they want?': 'Kaunsa plan chahiye?',
  '{amount} by {method}': '{amount}, {method} se',
  '{due} still due': '{due} abhi baaki',
  '{plan}, from {day}': '{plan}, {day} se',
  // R-1250 (24 Dec 2026): the "MettleUp access" card on Help and feedback. Words: member-words.
  'Day to day, MettleUp support sees only your gym’s totals (how many members, check-ins and money in all) and the owner’s own name and number, never a member’s name or number. MettleUp support can read your records when you let them, for one hour at most. In an emergency, such as a data leak or a legal order, MettleUp can open them itself for up to one hour, only to read them, never to change them. You then get an alert in the bell at once. The list below shows each of these emergencies and its reason.':
    'Roz ke kaam mein MettleUp support sirf aapke gym ke total dekhta hai (kul kitne members, check-ins aur paisa) aur owner ka apna naam aur number, kisi member ka naam ya number kabhi nahi. Jab aap permission dete hain, tab MettleUp support aapke records padh sakta hai, zyada se zyada ek ghante ke liye. Emergency mein, jaise data leak ya legal order, MettleUp khud records ek ghante tak khol sakta hai, sirf padhne ke liye, badalne ke liye kabhi nahi. Tab aapko bell mein turant alert milta hai. Neeche ki list mein aisi har emergency aur uski wajah dikhti hai.',
  'Let MettleUp support look (1 hour)': 'MettleUp support ko dekhne do (1 ghanta)',
  'Let MettleUp support look?': 'MettleUp support ko dekhne dein?',
  'MettleUp support can read your members, plans, receipts, check-ins, shop orders and staff list for the next hour, to help with what you asked. They cannot change anything. It closes by itself after an hour, and what they looked at is listed here.':
    'Aapki madad ke liye MettleUp support agle ek ghante tak aapke members, plans, receipts, check-ins, shop orders aur staff list padh sakta hai. Woh kuch badal nahi sakte. Ek ghante baad yeh apne aap band ho jata hai, aur unhone kya dekha, woh yahan list mein dikhta hai.',
  'Yes, for 1 hour': 'Haan, 1 ghante ke liye',
  'Close it now': 'Abhi band karo',
  'MettleUp access is not switched on for your gym yet.': 'MettleUp access abhi aapke gym ke liye on nahi hai.',
  'MettleUp support has not opened your records in the last 2 years.': 'Pichhle 2 saal mein MettleUp support ne aapke records nahi khole hain.',
  'The person who runs MettleUp’s systems can also read or change records without support access. Those reads and changes are not in this list. Automatic work by our servers, and looks at the nightly backup copy, are not in this list either.':
    'MettleUp ke systems chalane wala support access ke bina bhi records padh ya badal sakta hai. Aisa padhna ya badalna is list mein nahi dikhta. Hamare servers ka automatic kaam aur raat ki backup copy ko dekhna bhi is list mein nahi dikhta.',
  'This list shows only the newest entries. There may be older ones.': 'List mein sirf sabse nayi entries hain. Isse purani entries bhi ho sakti hain.',
  // F484: under the button that sends a receipt on WhatsApp (ui/useReceiptLink.ts RECEIPT_SEND_WORDS).
  'Making the receipt link…': 'Receipt ka link ban raha hai…',
  'This sends {name} a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}.':
    '{name} ko ek chhota message jaayega jismein poori receipt ka link hai. Link se koi bhi {day} tak bina sign in receipt khol sakta hai.',
  'This sends the member a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}.':
    'Member ko ek chhota message jaayega jismein poori receipt ka link hai. Link se koi bhi {day} tak bina sign in receipt khol sakta hai.',
  'The receipt link is not ready yet. Wait a few seconds for it, or tap the button now to send the receipt as plain text.':
    'Receipt ka link abhi taiyaar nahi hai. Kuch second rukiye, ya abhi button dabaiye aur receipt text mein jaayegi.',
  'This member\'s mobile number was just changed. The new number shows here in a few seconds, and then "{label}" comes back.':
    'Is member ka mobile number abhi badla gaya hai. Naya number kuch second mein yahan dikhega, phir "{label}" button wapas aa jaayega.',
  'This receipt was just cancelled at another desk. Do not give it to the member.':
    'Yeh receipt abhi doosre desk par cancel hui hai. Ise member ko mat dijiye.',
  'There is no internet. “{label}” comes back when you are connected.':
    'Internet nahi hai. Internet aane par “{label}” button wapas aa jaayega.',
  // desk-day-fixes (24 Dec 2026): the import's new plans, a member who is back, the next call, the sign-out question.
  'New plans from this file:':
    'Is file se naye plans:',
  'Rows with no plan name get the plan “Imported plan”: {length}':
    'Jin rows mein plan ka naam nahi hai, unhe “Imported plan” milega: {length}',
  '{branch}, rows with no plan name get the plan “Imported plan”: {length}':
    '{branch}, jin rows mein plan ka naam nahi hai, unhe “Imported plan” milega: {length}',
  'and {n} more':
    'aur {n}',
  'If a length is wrong, correct the plan name in your file, then tap “Choose another file”.':
    'Agar koi length galat hai, to apni file mein plan ka naam theek karein, phir “Choose another file” dabayein.',
  'We could not read the length of the new plans. After the import, open the Plans page and correct any length that is wrong.':
    'Naye plans ki length nahi padhi ja saki. Import ke baad Plans page kholein aur jo length galat hai, use theek karein.',
  '{name} is archived. When you save this plan, they come back to your Members list.':
    '{name} archived hain. Yeh plan save karne par woh aapki Members list mein wapas aa jayenge.',
  '{name} is back in your Members list.':
    '{name} aapki Members list mein wapas hain.',
  'The plan is saved, but {name} is still archived. Open their page and tap “Restore member”.':
    'Plan save ho gaya hai, par {name} abhi bhi archived hain. Unka page kholein aur “Restore member” dabayein.',
  // pause-request-told (F402): a member took a request back while the desk answered it.
  'The pause request from {name} is no longer there. They may have taken it back.':
    '{name} ki pause request ab yahan nahi hai. Shayad unhone use wapas le liya hai.',
  'The renewal request from {name} is no longer there. They may have taken it back.':
    '{name} ki renewal request ab yahan nahi hai. Shayad unhone use wapas le liya hai.',
  'Their plan is changed already. Open their page and look at the last day.':
    'Unka plan pehle hi badal chuka hai. Unka page kholein aur plan ka aakhri din dekhein.',
  'A new plan is already saved for them, and its fee is due. If they do not want it, open their page and cancel that plan.':
    'Unke liye naya plan pehle hi save ho gaya hai, aur uski fee baaki hai. Agar unhe yeh plan nahi chahiye, to unka page kholein aur woh plan cancel karein.',
  'A new plan is already saved for them, and its fee is due. If they do not want it, ask the owner to cancel that plan.':
    'Unke liye naya plan pehle hi save ho gaya hai, aur uski fee baaki hai. Agar unhe yeh plan nahi chahiye, to owner se woh plan cancel karne ko kahein.',
  '{name} is archived but has a plan. When the internet is on, tap “Restore member”.':
    '{name} archived hain, par unke paas plan hai. Internet aane par “Restore member” dabayein.',
  'When do you want to call {name} again? Tap a day to save it, or pick a date and tap “Save date”. If they want to join or said no, tap “Cancel” and use the buttons under their name.':
    '{name} ko dobara kab call karna hai? Din dabayein, woh save ho jayega. Ya date chunein aur “Save date” dabayein. Agar woh join karna chahte hain ya unhone mana kar diya, to “Cancel” dabayein aur unke naam ke neeche ke buttons use karein.',
  'Tap a day to save it, or pick a date and tap “Save date”.': 'Din dabayein, woh save ho jayega. Ya date chunein aur “Save date” dabayein.',
  'An earlier change was saved just now, because the internet came back. This day is not saved. Tap “Cancel”, look at the call-back day of {name}, and set the day again if it is wrong.':
    'Pehle wala badlav abhi save hua, kyunki internet wapas aa gaya. Yeh din save nahi hua. “Cancel” dabayein, {name} ka call-back din dekhein, aur galat ho to din dobara chunein.',
  'Your gym stays online. To come back, sign in with your mobile number and your PIN.':
    'Aapka gym online rehta hai. Wapas aane ke liye, apne mobile number aur PIN se sign in karein.',
  'You have no PIN yet. Tap Cancel and set your PIN first, so that you can come back by yourself. Without a PIN, ask an owner for a new sign-in code.':
    'Aapka PIN abhi nahi hai. Cancel dabayein aur pehle PIN set karein, taaki aap khud wapas aa sakein. PIN ke bina, owner se naya sign-in code maangein.',
  'You have no PIN yet. Tap Cancel and set your PIN first. Without a PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp to come back.':
    'Aapka PIN abhi nahi hai. Cancel dabayein aur pehle PIN set karein. PIN ke bina wapas aane ke liye, sign-in page par “PIN bhool gaye?” dabayein aur WhatsApp se verify karein.',
  'You have no PIN yet. Tap Cancel and set your PIN first, so that you can come back by yourself. Without a PIN, you need a sign-in code from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit.':
    'Aapka PIN abhi nahi hai. Cancel dabayein aur pehle PIN set karein, taaki aap khud wapas aa sakein. PIN ke bina, aapko doosre owner se, ya kisi aur device se jahan aap sign in hain, sign-in code chahiye. Dikkat ho to MettleUp ko contact@mettleup.fit par email karein.',
  'Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, ask an owner for a new sign-in code.':
    'Aapka gym online rehta hai. Wapas aane ke liye, apne mobile number aur PIN se sign in karein. Agar PIN kaam na kare, ya PIN nahi hai, to owner se naya sign-in code maangein.',
  'Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp.':
    'Aapka gym online rehta hai. Wapas aane ke liye, apne mobile number aur PIN se sign in karein. Agar PIN kaam na kare, ya PIN nahi hai, to sign-in page par “PIN bhool gaye?” dabayein aur WhatsApp se verify karein.',
  'Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, you need a sign-in code from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit.':
    'Aapka gym online rehta hai. Wapas aane ke liye, apne mobile number aur PIN se sign in karein. Agar PIN kaam na kare, ya PIN nahi hai, to aapko doosre owner se, ya kisi aur device se jahan aap sign in hain, sign-in code chahiye. Dikkat ho to MettleUp ko contact@mettleup.fit par email karein.',
  // R-1199: who opened WhatsApp for a member (logic/messageMarks.ts).
  '{name} opened WhatsApp with “{kind}” ({when})': '{name} ne “{kind}” ke liye WhatsApp khola ({when})',
  '{name} opened WhatsApp ({when})': '{name} ne WhatsApp khola ({when})',
  'today, {time}': 'aaj, {time}',
  'WhatsApp opened with “{kind}” ({when})': '“{kind}” ke liye WhatsApp khola gaya ({when})',
  'WhatsApp opened ({when})': 'WhatsApp khola gaya ({when})',
  // R-1200: who gets the gym's alerts (logic/webPush.ts), and a changed number of an app member (logic/numberChange.ts).
  'No phone or computer of your gym gets alerts now. You will see a new question or request only when you open the admin app.':
    'Abhi aapke gym ke kisi phone ya computer par alerts nahi aate. Naya sawaal ya request aapko tabhi dikhega jab aap admin app kholenge.',
  'No phone or computer gets alerts for {gym} now. You will see a new question or request only when you open the admin app.':
    'Abhi {gym} ke alerts kisi phone ya computer par nahi aate. Naya sawaal ya request aapko tabhi dikhega jab aap admin app kholenge.',
  'Stop the sound on this device': 'Is device par awaaz band karein',
  'Alerts are on': 'Alerts chalu hain',
  'This device now gets the alerts of your gym.': 'Ab is device par aapke gym ke alerts aayenge.',
  'This device gets the alerts of your other gym or branch. Turn on alerts on another phone or computer for this gym.':
    'Is device par aapke doosre gym ya branch ke alerts aate hain. Is gym ke liye kisi aur phone ya computer par alerts chalu karein.',
  'Alerts start again on this device when somebody from your gym signs in here.': 'Aapke gym ka koi is device par sign in karega, toh alerts phir chalu ho jaayenge.',
  'While the admin app is open, this device still makes a sound for new alerts.':
    'Admin app khula ho toh is device par naye alerts ki awaaz phir bhi aati hai.',
  '{name} uses the MettleUp app with the old number. After you save, their plan and its alerts stop in the app until they verify the new number there.':
    '{name} purane number se MettleUp app use karte hain. Save karne ke baad app mein unka plan aur uske alerts band ho jaayenge, jab tak woh app mein naya number verify nahi karte.',
  'Not saved. Check the internet and try again.': 'Save nahi hua. Internet check karke phir try karein.',
  yesterday: 'kal',
  // R-1202: an update while the tab stands open, how many joined in the app, AI credits on Help.
  'MettleUp was updated. Save what you are doing, then reload this page.':
    'MettleUp ka naya version aa gaya hai. Pehle apna kaam save karo, phir yeh page reload karo.',
  Reload: 'Reload karo',
  'Something on this page is not saved. Reload now? It will be lost.':
    'Is page par kuch save nahi hua hai. Abhi reload karein? Woh chala jayega.',
  'The page could not be reloaded. Check the internet and try again.':
    'Page reload nahi ho paya. Internet check karke phir try karo.',
  'The file was not made, because a part of this page did not load. Check the internet, reload this page, then try again.':
    'File nahi bani, kyunki is page ka ek hissa load nahi hua. Internet check karo, page reload karo, phir try karo.',
  'This is not about your file. A part of this page did not load. Check the internet, reload this page, then pick the file again.':
    'Aapki file ki wajah se nahi hua. Is page ka ek hissa load nahi hua. Internet check karo, page reload karo, phir file dobara chuno.',
  'Showing the first 50. Type more of the name or number.':
    'Pehle 50 dikh rahe hain. Naam ya number thoda aur likho.',
  'Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. To bring members in, open “Invite members” (on a phone, it is under More).':
    'Abhi tak koi MettleUp app mein aapke gym se nahi juda, isliye yeh kisi ko nahi dikhta. Members ko jodne ke liye “Invite members” kholein (phone par yeh More mein hai).',
  'Nobody has joined your gym in the MettleUp app yet, so nobody gets these now. To bring members in, open “Invite members” (on a phone, it is under More).':
    'Abhi tak koi MettleUp app mein aapke gym se nahi juda, isliye yeh kisi ko nahi milte. Members ko jodne ke liye “Invite members” kholein (phone par yeh More mein hai).',
  '1 member has joined your gym in the MettleUp app.':
    '1 member MettleUp app mein aapke gym se juda hai.',
  '{n} members have joined your gym in the MettleUp app.':
    '{n} members MettleUp app mein aapke gym se jude hain.',
  '1,000 or more':
    '1,000 ya zyada',
  'They can see this.':
    'Unhe yeh dikh sakta hai.',
  'They will see this after you save.': 'Save karne ke baad unhe yeh dikhega.',
  'They get these if reminders are on in their app.':
    'Agar unki app mein reminders on hain, toh unhe yeh milte hain.',
  'Ask for credits':
    'Credits maango',
  'Please add AI credits to our gym. How many we want: ':
    'Hamare gym mein AI credits jod do. Kitne chahiye: ',
  'We have your message about AI credits.':
    'AI credits ke baare mein aapka message mil gaya hai.',
  // R-1207, lines 18, 19, 20, 36
  '{by} got {n} extra days on {date}, after {friend} joined. Was that the thank-you for {friend}?':
    '{friend} ke judne ke baad, {date} ko {by} ko {n} extra din mil chuke hain. Kya woh {friend} ko laane ka thank-you tha?',
  '{by} got 1 extra day on {date}, after {friend} joined. Was that the thank-you for {friend}?':
    '{friend} ke judne ke baad, {date} ko {by} ko 1 extra din mil chuka hai. Kya woh {friend} ko laane ka thank-you tha?',
  '{by} also got {n} extra days by hand. Was that the thank-you for {friend}?':
    '{by} ko {n} extra din aur bhi diye gaye hain. Kya woh {friend} ko laane ka thank-you tha?',
  '{by} also got 1 extra day by hand. Was that the thank-you for {friend}?':
    '{by} ko 1 extra din aur bhi diya gaya hai. Kya woh {friend} ko laane ka thank-you tha?',
  'Yes, it is done': 'Haan, ho gaya hai',
  'No, give {n} free days': 'Nahi, {n} free din do',
  'No, give 1 free day': 'Nahi, 1 free din do',
  'Marked as given': 'Diya hua mark ho gaya',
  '{by} already got the days for {friend}. No more days were added.':
    '{by} ko {friend} ke liye din pehle hi mil chuke hain. Aur din nahi jode gaye.',
  'Thank {by}': '{by} ko thank-you',
  'Free days': 'Free din',
  'Free days added': 'Free din jud gaye',
  '{by} got {n} free days. Their plan now ends on {day}.': '{by} ko {n} free din mile. Unka plan ab {day} ko khatam hoga.',
  '{by} got 1 free day. Their plan now ends on {day}.': '{by} ko 1 free din mila. Unka plan ab {day} ko khatam hoga.',
  'There are no free days to give for this friend.': 'Is dost ke liye dene ko koi free din nahi hain.',
  'Give {n} free days': '{n} free din do',
  'Give 1 free day': '1 free din do',
  '{friend} joined. {by} invited them from the MettleUp app.': '{friend} jud gaye hain. {by} ne unhe MettleUp app se bulaya tha.',
  '{by}’s plan ends on {end}. With {n} free days it ends on {newEnd}.':
    '{by} ka plan {end} ko khatam hoga. {n} free din ke saath yeh {newEnd} ko khatam hoga.',
  '{by}’s plan ends on {end}. With 1 free day it ends on {newEnd}.':
    '{by} ka plan {end} ko khatam hoga. 1 free din ke saath yeh {newEnd} ko khatam hoga.',
  'You set these free days in Settings → Member app. If you tap Not now, you can still give them later from this enquiry.':
    'Yeh free din aapne Settings → Member app mein set kiye hain. “Abhi nahi” dabane par bhi aap baad mein isi enquiry se de sakte hain.',
  'Could not add the free days. Try again.': 'Free din nahi jude. Phir try karo.',
  'Open {friend}': '{friend} ka page kholo',
  '{by} got {n} free days for this friend.': '{by} ko is dost ke liye {n} free din mile.',
  '{by} got 1 free day for this friend.': '{by} ko is dost ke liye 1 free din mila.',
  '{by} is not on your member list, so the {n} free days cannot be added here.':
    '{by} aapki member list mein nahi hain, isliye {n} free din yahan nahi jud sakte.',
  '{by} is not on your member list, so the 1 free day cannot be added here.':
    '{by} aapki member list mein nahi hain, isliye 1 free din yahan nahi jud sakta.',
  '{by} has no plan running, so there is nothing to add the {n} free days to. Add them by hand when {by} renews.':
    '{by} ka koi plan nahi chal raha, isliye {n} free din jodne ke liye kuch nahi hai. Jab {by} renew karenge, tab inhe haath se jodo.',
  '{by} has no plan running, so there is nothing to add the 1 free day to. Add it by hand when {by} renews.':
    '{by} ka koi plan nahi chal raha, isliye 1 free din jodne ke liye kuch nahi hai. Jab {by} renew karenge, tab ise haath se jodo.',
  // R-1207, lines 9, 10, 13 to 16
  'Open Help and feedback': 'Help aur feedback kholo',
  'This look is for {branch} only. To change the look of another branch, first open that branch at the top of the screen.':
    'Yeh look sirf {branch} ke liye hai. Doosri branch ka look badalne ke liye, pehle screen ke upar se woh branch kholo.',
  'Includes the GST you collected': 'Isme aapka liya hua GST bhi hai',
  'Spent more than collected': 'Kamai se zyada kharcha hua',
  'Spent more than collected. Includes the GST you collected':
    'Kamai se zyada kharcha hua. Isme aapka liya hua GST bhi hai',
  'If your gym is registered for GST, this number shows on your receipts, and your prices then include GST.':
    'Agar aapka gym GST mein registered hai, toh yeh number aapki receipts par dikhta hai, aur tab aapke prices mein GST shaamil hota hai.',
  'If this branch is registered for GST, this number shows on its receipts, and its prices then include GST.':
    'Agar yeh branch GST mein registered hai, toh yeh number iski receipts par dikhta hai, aur tab iske prices mein GST shaamil hota hai.',
  // R-1207, lines 2, 5, 6, 7, 35
  'Record a payment for {plan}': '{plan} ka payment likhein',
  'Record a payment for {plan} from {day}': '{plan} ({day} se) ka payment likhein',
  'Nothing is owed for this plan now. Open the member’s page to see what they still owe.':
    'Is plan ke liye ab kuch baaki nahi hai. Aur kya baaki hai, woh member ke page par dekhein.',
  'Tap anywhere on this page to turn the alert sound on.':
    'Alert ki awaaz chalu karne ke liye is page par kahin bhi tap karein.',
  'Not confirmed yet: the internet dropped while this was saved. The receipt number can still change. Print or send the receipt after this line goes away.':
    'Yeh abhi confirm nahi hua hai: save karte waqt internet chala gaya tha. Receipt number abhi badal sakta hai. Jab yeh line hat jaye, tab receipt print karein ya bhejein.',
  // R-1207, lines 11, 37, 38
  'The discount cannot be more than the plan price of {price}.': 'Discount plan ke daam {price} se zyada nahi ho sakta.',
  'The joining fee for a new member is {fee}. Only the owner can remove it.':
    'Naye member ki joining fee {fee} hai. Ise sirf owner hata sakte hain.',
  'Amount received is more than the total.': 'Li hui rakam total se zyada hai.',
  '{amount} (fees {fees} + shop {shop})': '{amount} (fees {fees} + shop {shop})',
  'Shop orders are not loaded yet, so they are not counted.':
    'Shop ke orders abhi load nahi hue hain, isliye woh isme nahi gine gaye.',
  'Only the newest 300 shop orders are counted.': 'Sirf sabse naye 300 shop orders gine gaye hain.',
  '{name} owes nothing now.': '{name} ka abhi kuch baaki nahi hai.',
  'Nobody owes money now.': 'Abhi kisi ka paisa baaki nahi hai.',
  'Members who still have to pay will show here.': 'Jin members ke paise baaki hain, woh yahan dikhenge.',
  'Nothing due now': 'Abhi kuch baaki nahi',
  'Old plan, price {price}. Not counted as owed.': 'Purana plan, price {price}. Isse baaki mein nahi gina gaya.',
  'No dues': 'Kuch baaki nahi',
  'Nobody owes money': 'Kisi ka paisa baaki nahi',
  // F221, check-in by location (words: openspec checkin-by-location, design.md)
  'Check-in by location': 'Location se check-in',
  'When a member works out at your gym and saves the workout in the MettleUp app, MettleUp marks their attendance. They allow location once.':
    'Jab member aapke gym mein workout karke use MettleUp app mein save karta hai, MettleUp uski hazri laga deta hai. Use location sirf ek baar allow karni hai.',
  'When this is on, the newest member app has no check-in button. Members can still scan your QR poster or check in at the desk.':
    'Jab yeh on hai, naye member app mein check-in ka button nahi hota. Members tab bhi aapka QR poster scan kar sakte hain ya desk par check-in kar sakte hain.',
  'Members need the newest MettleUp app.': 'Members ke paas sabse naya MettleUp app hona chahiye.',
  'How it works': 'Yeh kaise kaam karta hai',
  'Let members check in by location': 'Members ka check-in location se hone dein',
  'You skipped this step. You can turn it on at any time.': 'Aapne yeh step chhod diya. Aap ise kabhi bhi on kar sakte hain.',
  'You skipped this step. You can turn it on here at any time.': 'Aapne yeh step chhod diya. Aap ise yahan kabhi bhi on kar sakte hain.',
  'Not at your gym now? Leave this step open and do it there.': 'Abhi gym mein nahi hain? Yeh step khula chhod dein aur gym mein jaakar karein.',
  'Skip this step': 'Yeh step chhod dein',
  'When this is on, the Gym tab of the newest member app has no check-in button. If a member does not allow location, or the app cannot find them at your gym, the app offers to scan the QR poster after the workout. A member who does not save a workout can scan the QR poster with the phone’s camera, or check in at the front desk.':
    'Jab yeh on hai, naye member app ke Gym tab mein check-in ka button nahi hota. Agar member location allow nahi karta, ya app ko woh aapke gym mein nahi milta, to workout ke baad app QR poster scan karne ka option deta hai. Jo member workout save nahi karta, woh phone ke camera se QR poster scan kare ya front desk par check-in kare.',
  'A new or changed spot reaches your members’ phones within 12 hours. These visits also count for a workout offer, and you see how many came by location.':
    'Nayi ya badli hui jagah 12 ghante ke andar aapke members ke phone tak pahunchti hai. Yeh visits workout offer mein bhi gini jaati hain, aur aapko dikhta hai ki kitni location se aayi hain.',
  'Use this spot': 'Yahi jagah use karein',
  'Finding this spot…': 'Jagah dhoondh rahe hain…',
  'Paste it from Google Maps': 'Google Maps se paste karein',
  'Stand inside your gym with your phone, then tap “Use this spot”.': 'Phone lekar apne gym ke andar khade rahein, phir “Yahi jagah use karein” tap karein.',
  'Spot from Google Maps': 'Google Maps wali jagah',
  'In Google Maps, hold your finger on your gym. Copy the two numbers and paste them here.':
    'Google Maps mein apne gym par ungli daba kar rakhein. Dono numbers copy karke yahan paste karein.',
  Next: 'Aage',
  'Is this {gym}?': 'Kya yeh {gym} hai?',
  'Open the map. If the pin is on your gym, tap “Yes, save”.': 'Map kholein. Agar pin aapke gym par hai, toh “Haan, save karein” tap karein.',
  'See the spot on Google Maps': 'Google Maps par jagah dekhein',
  'No, go back': 'Nahi, wapas jayein',
  'Members check in by location at {gym}. Saved on {day}. Visits by location in 7 days: {n}.':
    '{gym} mein members ka check-in location se hota hai. {day} ko save hua. 7 din mein location se visits: {n}.',
  'Set the spot again': 'Jagah phir se set karein',
  'Check-in by location is off. Your spot is saved.': 'Location se check-in off hai. Aapki jagah save hai.',
  'Check-in by location is for gyms with one branch for now. Members of your branches use the QR poster or the desk.':
    'Location se check-in abhi sirf ek branch wale gyms ke liye hai. Aapki branches ke members QR poster ya desk se check-in karein.',
  'Turn off check-in by location?': 'Location se check-in off karna hai?',
  'Members then check in at the desk or with the QR poster.': 'Phir members desk par ya QR poster se check-in karenge.',
  'This device cannot find the exact spot. Open this page on your phone, inside your gym, and tap again. Or paste the spot from Google Maps.':
    'Is device ko sahi jagah nahi mil rahi. Yeh page gym ke andar apne phone par kholein aur phir se tap karein. Ya Google Maps se jagah paste karein.',
  'Your browser does not share its location with this page. Allow location for this page, then tap again. Or paste the spot from Google Maps.':
    'Aapka browser is page ko apni location nahi de raha. Is page ke liye location allow karein, phir se tap karein. Ya Google Maps se jagah paste karein.',
  'We cannot read a spot in this text. Paste two numbers, for example 19.0760, 72.8777.':
    'Is text mein jagah samajh nahi aayi. Do numbers paste karein, jaise 19.0760, 72.8777.',
  'Please paste the two numbers, not a link. In Google Maps, hold your finger on your gym to see them.':
    'Link nahi, dono numbers paste karein. Unhe dekhne ke liye Google Maps mein apne gym par ungli daba kar rakhein.',
  'This spot is not in India. Please copy the two numbers again.':
    'Yeh jagah India mein nahi hai. Dono numbers phir se copy karein.',
  'Could not save. Check your internet, then tap again.': 'Save nahi hua. Internet dekhein, phir se tap karein.',
  'We could not load this. Check your internet.': 'Yeh load nahi hua. Internet dekhein.',
  'In by location': 'Location se aaye',
  'Checked in by location with the MettleUp app': 'MettleUp app se, location se check-in hua',
  // Workout offer: the line under the three boxes (F662).
  '{workouts} workouts within {window} days = 1 extra day': '{window} din mein {workouts} workouts = 1 din extra',
  '{workouts} workouts within {window} days = {days} extra days': '{window} din mein {workouts} workouts = {days} din extra',
  '{min} to {max}. The day of joining is day 1.': '{min} se {max}. Join karne ka din hi day 1 hai.',
  'The offer shows here when the numbers are right.': 'Number sahi hone par offer yahan dikhega.',
  'You cannot change these numbers after the start. Members who join keep them.': 'Shuru hone ke baad yeh numbers nahi badalte. Jo member join karte hain, unke liye yahi rehte hain.',
  'Give {days} extra days to each member who does {workouts} workouts?': '{workouts} workouts karne wale har member ko {days} din extra dein?',
  // Workout offer: how many of the days are by location only.
  '1 of the {total} workouts was checked in by location only.': '{total} workouts mein se 1 ka check-in sirf location se hua.',
  '{n} of the {total} workouts were checked in by location only.': '{total} workouts mein se {n} ka check-in sirf location se hua.',
  'Please look, then tap Give.': 'Pehle dekh lein, phir Give par tap karein.',
  'When a workout was checked in by location only, the member waits under “Ready for reward” for your tap.':
    'Agar kisi workout ka check-in sirf location se hua, to member “Ready for reward” mein aapke tap ka intezaar karega.',
  'MettleUp gives the days when a member qualifies. When a workout was checked in by location only, you give the days with one tap.':
    'Member ka target poora hone par MettleUp din de deta hai. Agar kisi workout ka check-in sirf location se hua, to aap ek tap se din dete hain.',
  'Desk, QR poster and location': 'Desk, QR poster aur location',
  'Desk, QR poster and location check-ins count.': 'Desk, QR poster aur location ke check-in gine jaate hain.',

  // R-1212: the Hindi help videos on Help and feedback
  'Hindi videos for new members': 'Naye members ke liye Hindi videos',
  'Watch a video yourself, or send it to a member who needs help.': 'Video khud dekho, ya us member ko bhejo jise madad chahiye.',
  'Hindi video for new members': 'Naye members ke liye Hindi video',
  'Watch the video yourself, or send it to a member who needs help.': 'Video khud dekho, ya us member ko bhejo jise madad chahiye.',
  'How to join the gym in the app': 'App mein gym kaise join karein',
  'How to start the first workout': 'Pehla workout kaise shuru karein',
  'Watch on YouTube': 'YouTube par dekho',
  'Send to a member on WhatsApp': 'Member ko WhatsApp par bhejo',
  // R-1320: the bell's line about our reply (logic/helpHistory.ts HELP_HISTORY_WORDS).
  'The MettleUp team replied to your question': 'MettleUp team ne aapke sawal ka jawab diya hai',
  'The MettleUp team replied to you': 'MettleUp team ne aapko jawab diya hai',
  'Questions you send to MettleUp show here, with their answers.': 'Aap MettleUp ko jo sawal bhejte hain, woh yahan jawab ke saath dikhte hain.',
  'Questions you send from this browser show here, with their answers.': 'Is browser se bheje gaye sawal yahan jawab ke saath dikhte hain.',
  'Read the reply': 'Jawab padhein',
  // R-1244: a member under 18 (logic/guardian.ts).
  'Parent or guardian who agreed': 'Maata-pita ya guardian, jinhone haan kaha',
  'This member is under 18. Ask a parent or guardian, then type their name.':
    'Yeh member 18 saal se kam hai. Maata-pita ya guardian se poochhein, phir unka naam likhein.',
  'This member is under 18. Type the name when a parent or guardian agrees.':
    'Yeh member 18 saal se kam hai. Jab maata-pita ya guardian haan kahein, tab unka naam likhein.',
  'Type the name of the parent or guardian who agreed. No parent here? Add this member when a parent or guardian agrees.':
    'Haan kehne wale maata-pita ya guardian ka naam likhein. Abhi yahan koi nahi hai? Unki haan ke baad is member ko jodein.',
  'Type the name of the parent or guardian who agreed. No parent here? Leave the date of birth as it was for now.':
    'Haan kehne wale maata-pita ya guardian ka naam likhein. Abhi yahan koi nahi hai? Janam taarikh ko abhi pehle jaisa hi rehne dein.',
  '1 member in this file is under 18. Ask their parent or guardian, then add the name on the member’s page.':
    'Is file mein 1 member 18 saal se kam hai. Unke maata-pita ya guardian se poochhein, phir member ke page par naam likhein.',
  '{n} members in this file are under 18. Ask a parent or guardian of each one, then add the name on the member’s page.':
    'Is file mein {n} members 18 saal se kam hain. Har ek ke maata-pita ya guardian se poochhein, phir member ke page par naam likhein.',
  'Parent or guardian': 'Maata-pita ya guardian',
  '{name} agreed on {day}': '{name} ne {day} ko haan kaha',
  'Not asked yet. Add the name with "Edit".': 'Abhi poocha nahi. "Edit" se naam likhein.',
  'Add member: for a birth date under 18, type the name of the parent or guardian who agreed. The member’s page shows the name and the day.':
    'Add member: agar janam taarikh 18 saal se kam ki hai, to haan kehne wale maata-pita ya guardian ka naam likhein. Member ke page par naam aur din dikhta hai.',

  // R-1210
  'Their plan was cancelled. They have no plan now.': 'Inka plan cancel ho gaya hai. Abhi inka koi plan nahi hai.',
  'Your MettleUp plan and your payments': 'Aapka MettleUp plan aur aapke payments',
  'See your MettleUp plan and how to pay for it.': 'Apna MettleUp plan dekhein, aur yeh bhi ki payment kaise karein.',
  'This sheet looks like another list, not your members. Everybody you add from it becomes a member.':
    'Yeh sheet aapke members ki nahi, kisi aur list ki lagti hai. Isse aap jise bhi add karenge, woh member ban jayega.',
  // The names of the details that were not saved: the words of their boxes in the form.
  Email: 'Email',
  Gender: 'Gender',
  'Date of birth': 'Janam taarikh',
  Address: 'Pata',
  'Emergency contact': 'Emergency mein kisko call karein',
  'Emergency number': 'Emergency number',
  Notes: 'Notes',
  'Can train at every branch': 'Can train at every branch',
  // The gym's space is full, or its pictures of the day are added (shop/gymFull.ts). Words: member-words.
  'This was not saved, because your gym’s space on MettleUp is full. Everything saved before is safe. Write to contact@mettleup.fit and we will add space.':
    'Yeh save nahi hua, kyunki MettleUp par aapke gym ki jagah bhar gayi hai. Pehle ka sab kuch safe hai. contact@mettleup.fit par likho, hum jagah badha denge.',
  'This was not saved, because your gym’s space on MettleUp is full. Everything saved before is safe. To go on, open Settings and follow “This is the demo gym”.':
    'Yeh save nahi hua, kyunki MettleUp par aapke gym ki jagah bhar gayi hai. Pehle ka sab kuch safe hai. Aage badhne ke liye Settings kholo aur “This is the demo gym” mein jo likha hai woh karo.',
  'No more pictures can be added today. Everything else still saves. Try again after 24 hours, or write to contact@mettleup.fit.':
    'Aaj aur photos nahi jod sakte. Baaki sab save hota hai. 24 ghante baad phir try karo, ya contact@mettleup.fit par likho.',
  'An earlier payment of this member is kept on this device and goes by itself when there is space. Do not take it again. Write to contact@mettleup.fit and we will add space.':
    'Is member ka pehle wala payment is device par rakha hai. Jagah milte hi woh apne aap chala jayega. Woh paisa dobara mat lo. contact@mettleup.fit par likho, hum jagah badha denge.',
  'No more member photos can be added yet. Everything else still saves. Write to contact@mettleup.fit and we will add space.':
    'Abhi members ki aur photos nahi jod sakte. Baaki sab save hota hai. contact@mettleup.fit par likho, hum jagah badha denge.',
  'Nothing in this browser was lost. After we add space, tap “Finish going online”.':
    'Is browser mein kuch bhi nahi khoya. Jagah badhne ke baad “Finish going online” dabao.',

  // R-1211: one set of quick buttons for the whole gym
  'Every phone and computer of this gym shows these buttons.': 'Is gym ke har phone aur computer par yehi buttons dikhenge.',
  'Your change may still be saved when the internet is back.': 'Internet wapas aane par aapka badlaav save ho sakta hai.',

  // R-1314: a form with typed words asks before it closes (logic/formTyped.ts). Words: member-words.
  'Close this form? What you typed and did not save will be lost.': 'Form band karein? Jo aapne likha aur save nahi kiya, woh chala jayega.',
  '{name} is saved. The plan is not. Close this form?': '{name} save ho gaye. Plan save nahi hua. Form band karein?',
  'The last save may still go through. Close this form, then look at the page before you do it again.':
    'Pichhla save ab bhi ho sakta hai. Yeh form band karein, phir dobara karne se pehle page dekhein.',
  'Close form': 'Form band karein',
  'Keep typing': 'Likhna jaari rakhein',
  'Stay here': 'Yahin rahein',

  // R-1313: what a branch pays MettleUp (logic/payMettleUp.ts branchPriceLine, ui/BillingOnline.tsx)
  '{branch} is an extra branch, so it pays half price. Pay for each branch separately.': '{branch} extra branch hai, isliye iska price aadha hai. Har branch ke liye alag payment karein.',
  '{branch} is your first branch, so it pays the full price. Each extra branch pays half. Pay for each branch separately.':
    '{branch} aapki pehli branch hai, isliye iska price poora hai. Har extra branch ka price aadha hai. Har branch ke liye alag payment karein.',
  'The price for one branch. Each extra branch pays half.': 'Yeh ek branch ka price hai. Har extra branch ka price aadha hai.',
  'This is an extra branch, so it pays half price.': 'Yeh extra branch hai, isliye iska price aadha hai.',
  'Pro for life costs the same for every branch.': 'Pro for life ka price har branch ke liye same hai.',
  'This reference number was already sent. Look at “Your payments” at the top. If you have more than one branch, pay for each branch separately.':
    'Yeh reference number pehle hi bheja ja chuka hai. Upar “Your payments” dekhein. Agar aapki ek se zyada branch hain, toh har branch ke liye alag payment karein.',
  // F658 (R-1415): the calm Today page.
  'Needs you': 'Aapka kaam',
  'Show less': 'Kam dikhao',
  'Show {n} more': '{n} aur dikhao',
  'See': 'Dekho',
  'Confirm': 'Pakka karo',
  'Collect': 'Fees lo',
  'Give': 'Do',
  'New': 'Naya',
  '{a} and {b}': '{a} aur {b}',
  '{name}': '{name}',
  '{name} wants to join': '{name} join karna chahte hain',
  '{n} person wants to join': '{n} person join karna chahte hain',
  '{n} people want to join': '{n} log join karna chahte hain',
  '{from} to {to}': '{from} se {to} tak',
  '{plan} · {total}': '{plan} · {total}',
  'Their free trial ended on {date}': 'Unka free trial {date} ko khatam hua',
  '{name} needs their number confirmed': '{name} ka number pakka karna hai',
  'They typed it at the check-in poster': 'Unhone yeh check-in poster par likha',
  '{name} ordered from your shop': '{name} ne aapki shop se order kiya',
  '{n} check-in number to confirm': '{n} check-in number pakka karna hai',
  '{n} check-in numbers to confirm': '{n} check-in number pakke karne hain',
  '{name} asks to be added': '{name} ne add karne ko kaha hai',
  '{n} person asks to be added': '{n} ne add karne ko kaha hai',
  '{n} people ask to be added': '{n} logon ne add karne ko kaha hai',
  'Their number is not on your list': 'Unka number aapki list mein nahi hai',
  '{n} new shop order to get ready': '{n} naya shop order taiyar karna hai',
  '{n} new shop orders to get ready': '{n} naye shop order taiyar karne hain',
  '{n} member question to answer': '{n} member ke sawaal ka jawab dena hai',
  '{n} member questions to answer': '{n} member sawaalon ka jawab dena hai',
  '{n} member message to reply to': '{n} member message ka jawab dena hai',
  '{n} member messages to reply to': '{n} member message ka jawab dena hai',
  '{n} person to call today': 'Aaj {n} ko call karna hai',
  '{n} people to call today': 'Aaj {n} logon ko call karna hai',
  '{n} shop order has online money to give back': '{n} shop order ka online paisa wapas dena hai',
  '{n} shop orders have online money to give back': '{n} shop order ka online paisa wapas dena hai',
  '{name} came in today': '{name} aaj aaye',
  '{n} members came in with an ended plan or fees due': '{n} member aaye jinka plan khatam hai ya fees baaki hai',
  '{name}: fees due today': '{name}: aaj fees deni hai',
  'Fees due today: {n} members': 'Aaj fees deni hai: {n} members',
  '{name}: plan ends today': '{name}: plan aaj khatam ho raha hai',
  '{n} plans end today': '{n} plan aaj khatam ho rahe hain',
  '1 reward to give': '1 reward dena hai',
  '{n} rewards to give': '{n} reward dene hain',
  '{n} request to answer': '{n} request ka jawab dena hai',
  '{n} requests to answer': '{n} request ka jawab dena hai',
  '{name}: pause.': '{name}: pause.',
  '{name}: renewal.': '{name}: renewal.',
  '{name}: first plan.': '{name}: pehla plan.',
  'Only the owner can approve a pause.': 'Pause sirf owner approve kar sakta hai.',
  'Their number is on an old record': 'Unka number ek purane record par hai',
  'Nobody stopped coming.': 'Kisi ne aana band nahi kiya.',
  'You began check-ins less than 2 weeks ago. After 2 weeks you see here who stops coming.': 'Aapne check-in 2 hafte se kam pehle shuru kiya. 2 hafte baad yahan dikhega ki kaun aana band kar raha hai.',
  'Turn on alerts on this device': 'Is device par alerts chalu karein',
  'Alerts are off for this device.': 'Is device par alerts band hain.',
  'Alerts are blocked in this browser. Allow notifications for this site in the browser settings to get them.': 'Is browser mein alerts block hain. Alerts paane ke liye browser settings mein is site ke liye notifications allow karein.',
  'Open shop': 'Shop kholein',
  'Shop today': 'Aaj ki shop',
  'new order': 'naya order',
  'new orders': 'naye orders',
  'ready for pickup': 'lene ke liye taiyaar',
  'sold today': 'ki aaj sale hui',
  'Nobody stopped coming. If a plan ends in the next 7 days, look in “Plans to renew”.': 'Kisi ne aana band nahi kiya. Jinka plan agle 7 din mein khatam hoga, unhe “Plans to renew” mein dekho.',
  '{n} more.': '{n} aur.',
  '{name} asks to pause their plan': '{name} ne plan pause maanga hai',
  '{name} asks for a plan': '{name} ne plan maanga hai',
  '{name} asks to renew their plan': '{name} ne renewal maanga hai',
  'Gym code & QR poster': 'Gym code aur QR poster',
  'Put the admin app on your phone': 'Admin app apne phone par lagao',
  'Install the admin app on this computer': 'Admin app is computer par lagao',
  'It opens from your home screen, in one tap.': 'Ye home screen se ek tap mein khulta hai.',
  '1 answered request from the app': 'App ki 1 request ka jawab de diya',
  '{n} answered requests from the app': 'App ki {n} request ka jawab de diya',
  '1 free trial is running': '1 free trial chal raha hai',
  '{n} free trials are running': '{n} free trial chal rahe hain',
  '1 join request for a later day': '1 join request baad ke din ke liye',
  '{n} join requests for a later day': '{n} join request baad ke din ke liye',
  'No internet. New requests show here when it is back.': 'Internet nahi hai. Nayi requests internet aane par yahan dikhengi.',
  'Looking for new requests…': 'Nayi requests dekh rahe hain…',
  'Could not look for new requests.': 'Nayi requests nahi dekh paaye.',
  'Nobody is waiting for you': 'Koi aapka intezaar nahi kar raha',
  'New requests show here by themselves.': 'Nayi requests yahan apne aap dikhengi.',
  'If you have time, send them a reminder.': 'Time ho toh unhe reminder bhejo.',
  'Joined yesterday. No visit yet.': 'Kal join kiya. Abhi tak nahi aaye.',
  'Joined {n} days ago. No visit yet.': '{n} din pehle join kiya. Abhi tak nahi aaye.',
  'Only 1 visit in {n} days.': '{n} din mein sirf 1 baar aaye.',
  'Only {v} visits in {n} days.': '{n} din mein sirf {v} baar aaye.',
  'Joined yesterday. Never checked in.': 'Kal join kiya. Kabhi check-in nahi kiya.',
  'Joined {n} days ago. Never checked in.': '{n} din pehle join kiya. Kabhi check-in nahi kiya.',
  '{n} days away.': '{n} din se nahi aaye.',
  '{n} days away. Usually comes every day.': '{n} din se nahi aaye. Aam taur par roz aate hain.',
  '{n} days away. Usually comes {k} times a week.': '{n} din se nahi aaye. Aam taur par hafte mein {k} baar aate hain.',
  '{n} days away. Usually comes every {gap} days.': '{n} din se nahi aaye. Aam taur par har {gap} din mein aate hain.',
  'You wrote to all of them in the last 3 days.': 'Pichhle 3 din mein aapne sabko message kiya hai.',
  'Check members in for a few days. Then you see here who stops coming.': 'Kuch din members ka check-in karo. Phir yahan dikhega ki kaun aana band kar raha hai.',
  'Alerts are off on this device.': 'Is device par alerts band hain.',
  'Start with your first member': 'Pehle member se shuru karo',
  'This page fills up as you add members, plans and visits.': 'Members, plans aur visits add karne par yeh page bharta jayega.',
  'When you have time': 'Jab time ho',
  'Latest from your members': 'Members ki taaza khabar',
  'Latest from your members and MettleUp': 'Members aur MettleUp ki taaza khabar',
  '{n} new': '{n} naye',
  'Nothing new': 'Kuch naya nahi',
  'Nothing new in the last 24 hours.': 'Pichhle 24 ghante mein kuch naya nahi.',
  'Plans to renew': 'Renew karne wale plan',
  '1 ends in 7 days': '7 din mein 1 khatam',
  '{n} end in 7 days': '7 din mein {n} khatam',
  '{n} ended': '{n} khatam ho gaye',
  'Fees to collect': 'Lene wali fees',
  'Ask, or see the ideas for today': 'Pucho, ya aaj ke ideas dekho',
  'Today in numbers': 'Aaj ke number',
  '{amount} collected': '{amount} aaye',
  '{n} came in': '{n} log aaye',
  'Your numbers': 'Aapke numbers',
  'Last week is ready to share': 'Pichhla hafta share karne ke liye taiyar hai',
  'How your gym is doing': 'Gym kaisa chal raha hai',
  'Not turned on yet': 'Abhi on nahi hai',
  'Nobody has stopped coming': 'Kisi ne aana band nahi kiya',
  // F658: the daily alert "Members who stopped coming" (Settings, Alerts) and the list on Visits.
  'Every day': 'Har din',
  'Once a week, on Monday': 'Hafte mein ek baar, Monday ko',
  'Never': 'Kabhi nahi',
  'You get one alert in the morning, and only when one more member stops coming.': 'Subah ek hi alert aata hai, aur tabhi jab koi aur member aana band karta hai.',
  'You get no alert. The list on Today and Visits stays.': 'Koi alert nahi aayega. Today aur Visits par list rahegi.',
  'Members who stopped coming: every day.': 'Jin members ne aana band kiya: har din.',
  'Members who stopped coming: once a week, on Monday.': 'Jin members ne aana band kiya: hafte mein ek baar, Monday ko.',
  'Members who stopped coming: never.': 'Jin members ne aana band kiya: kabhi nahi.',
  'Just added': 'Abhi list mein aaye',
};
