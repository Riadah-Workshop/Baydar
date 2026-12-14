// Privacy policy and terms of use, in Arabic (main) and English.
// DRAFT: every "[TO FILL: …]" is a fact or decision the owner must supply before launch,
// and the text should be reviewed by a lawyer. The pages show a "draft" notice while any remain.
// Describe only what the code really does: update this file whenever a feature changes what data
// is collected, where it goes, or who can see it.

export type Lang = 'ar' | 'en';
export type LegalSection = { heading: string; body: string[] }; // a line starting with "• " is a bullet
export type LegalDoc = { title: string; updated: string; intro: string[]; sections: LegalSection[] };

export const TO_FILL = '[TO FILL';
export const hasPlaceholders = (d: LegalDoc) =>
  [d.title, d.updated, ...d.intro, ...d.sections.flatMap((s) => [s.heading, ...s.body])].some((t) => t.includes(TO_FILL));

// ------------------------------------------------------------------ privacy (Arabic)
const privacyAr: LegalDoc = {
  title: 'سياسة الخصوصية',
  updated: 'تاريخ السريان: [TO FILL: تاريخ السريان]',
  intro: [
    'تشرح هذه السياسة بلغة بسيطة ما يجمعه تطبيق وموقع «بيدر» من بيانات، ولماذا، ومن يراها، وأين تُحفظ، وكيف تحذفها.',
    'بيدر لا يحتوي على إعلانات ولا على أدوات تتبّع أو تحليلات، ولا نشارك بياناتك مع المعلنين.',
  ],
  sections: [
    {
      heading: '1. من المسؤول عن بياناتك',
      body: [
        'الجهة المسؤولة عن بياناتك (المتحكم في البيانات): [TO FILL: الاسم القانوني للجهة]، المسجلة في [TO FILL: بلد التسجيل] برقم [TO FILL: رقم السجل التجاري أو التسجيل]، وعنوانها: [TO FILL: العنوان البريدي].',
        'للتواصل في أي سؤال أو طلب يخص بياناتك: [TO FILL: بريد إلكتروني لطلبات الخصوصية].',
      ],
    },
    {
      heading: '2. ما نجمعه ولماذا',
      body: [
        'الحساب: اسمك، ورقم هاتفك أو بريدك الإلكتروني (للدخول)، وكلمة السر (تُحفظ مشفّرة ولا نراها)، وبلدك ومحافظتك وقريتك إن كتبتها، وما تعمل فيه (زراعة، مواشٍ، دواجن) أو صفتك المهنية. نستخدمها لتشغيل حسابك، وإظهار ما يناسبك فقط، وإيصال طلبك إلى المختصين في منطقتك.',
        'رقم للتواصل (اختياري): إن سجّلت بالبريد يمكنك إضافة رقم يظهر للطبيب أو المهندس بعد قبول طلبك فقط.',
        'المختصون (أطباء بيطريون ومهندسون زراعيون): رقم بطاقة النقابة أو الترخيص الذي ترسله للتوثيق، وحالة التوثيق، وهل أنت متاح لاستقبال الطلبات. وفي النظام مكان خاص مغلق لوثائق التوثيق إن أُرسلت.',
        'سجلات مزرعتك: الأراضي (الاسم، المساحة، الري، تحليل التربة، المحاصيل السابقة والحالية)، والحيوانات وسجلاتها (اللقاحات، العلاجات، الولادات، الحليب…)، والمداجن وسجلها اليومي ودفعات التفقيس. نحفظها لتعرضها أنت وتصلك التذكيرات والنصائح المناسبة.',
        'الموقع: لا نقرأ موقعك إلا حين تضغط بنفسك لتحديد موقع أرضك أو مدجنتك، وبإذن «أثناء استخدام التطبيق» فقط، ولا نتتبعك في الخلفية. يُحفظ الموقع مع أرضك. وفي «مسح الأرض» تُحفظ نقاط الزوايا والعلامات التي تضعها (الإحداثيات، والارتفاع، ودقة القياس، وملاحظتك) والصور التي ترفقها بها.',
        'حساباتي (المصاريف والدخل): المبالغ والفئات والملاحظات التي تكتبها. هذه لك وحدك، ولا يستطيع حتى مشرفو بيدر قراءتها.',
        'طلبات المختصين والرسائل: وصف المشكلة، وهل هي عاجلة، والحيوان أو الأرض المرتبطة بها، ومحافظتك وقريتك، والرسائل بينك وبين المختص، وتقييمك بعد الإغلاق.',
        'تشخيص الصور: الصورة التي تلتقطها لنبتة أو حيوان أو طير، والنوع الذي تختاره، وملاحظتك، والنتيجة. يصغّر التطبيق الصورة ويحفظها من جديد بصيغة JPEG قبل إرسالها.',
        '«اسأل بيدر»: نص سؤالك والجواب، وهل سألت بصوتك.',
        'التنبيهات: إذا سمحت بالإشعارات نحفظ رمز الإشعارات الخاص بهاتفك (حتى 5 هواتف لكل حساب) لإرسال تنبيهات الصقيع، وتفضيلك لتشغيلها أو إيقافها. أما التذكيرات العادية فتُجدول على هاتفك نفسه.',
        'رموز التحقق: عند الدخول برقم الهاتف نحفظ بصمة مشفّرة للرقم (وليس الرقم نفسه) مدة 24 ساعة فقط، لنعرف إن كان الطلب إعادة إرسال.',
        'سجل الأمان: نسجل بعض الأحداث المهمة مثل إنشاء الحساب وحذفه وقبول الطلبات وقرارات الإدارة في التوثيق والإيقاف، لحماية الخدمة ومنع إساءة الاستخدام.',
        'سجلات تقنية: قد تسجل خدمات الاستضافة التي نستخدمها معلومات تقنية مثل عنوان IP ووقت الطلب ضمن سجلاتها التشغيلية. برامجنا على الخادم لا تكتب في سجلاتها صورك ولا أسئلتك ولا رقمك.',
      ],
    },
    {
      heading: '3. ما يُحفظ على جهازك',
      body: [
        '• جلسة الدخول: في خزنة الهاتف المشفّرة (Keychain أو Keystore)، أو في متصفحك على الموقع.',
        '• نسخة من بياناتك والتغييرات التي لم تُرسل بعد، ليعمل التطبيق دون إنترنت. تُمسح عند تسجيل الخروج أو حذف الحساب.',
        '• إعدادات التذكيرات وتذكيراتك الخاصة، وآخر طقس جُلب، والبلد الذي اخترته في الصفحة الرئيسية.',
        '• على الموقع: يحفظ المتصفح ملفات الموقع نفسه ليفتح دون إنترنت، ولا يحفظ فيها بياناتك الشخصية.',
      ],
    },
    {
      heading: '4. من يرى بياناتك',
      body: [
        '• أنت: كل بياناتك.',
        '• المختصون: الطلب المفتوح يراه المختصون الموثّقون من النوع المطلوب في بلدك (وفي محافظتك إن حددتها). بعد أن يقبل مختص طلبك يرى اسمك ورقمك، ويرى سجل الحيوان أو الأرض المرتبطة بالطلب، بما فيها موقع الأرض ونقاطها وصورها، ويستطيع إضافة علاج أو لقاح إلى سجل الحيوان. وأنت ترى اسمه ورقمه.',
        '• مشرفو بيدر: يستطيعون الاطلاع على الحسابات وسجلات المزرعة والطلبات والرسائل ووثائق التوثيق، للدعم والتوثيق ومنع الإساءة. لا يستطيعون قراءة «حساباتي» ولا تشخيص الصور ولا أسئلة «اسأل بيدر».',
        '• لا أحد غير ذلك داخل التطبيق.',
      ],
    },
    {
      heading: '5. الجهات التي تعالج بياناتك لصالحنا',
      body: [
        'نستعين بمزودين لتشغيل الخدمة، ويعالج كل منهم ما يلزم فقط:',
        '• Supabase: استضافة قاعدة البيانات والملفات والدخول وبرامج الخادم. الخوادم في أيرلندا (الاتحاد الأوروبي).',
        '• Anthropic (الولايات المتحدة): نموذج الذكاء الاصطناعي Claude. نرسل إليه صورة التشخيص مع النوع وملاحظتك ومحافظتك والشهر، أو نص سؤالك مع بلدك ومحافظتك ونوع نشاطك وتاريخ اليوم. لا نرسل اسمك ولا رقمك ولا بريدك.',
        '• خدمة تحويل الكلام إلى نص: حين تسأل بصوتك يحوّل جهازك أو متصفحك صوتك إلى نص، وقد يرسل الصوت إلى مزوده لهذا الغرض: Google على أندرويد ومتصفح Chrome، وApple على الآيفون وSafari. بيدر لا يستقبل صوتك، بل النص فقط. أما قراءة الأجوبة بصوت عالٍ فتتم على جهازك.',
        '• Meta (واتساب) وInfobip (الرسائل النصية): إيصال رمز التحقق إلى رقمك عند الدخول بالهاتف.',
        '• مزود البريد الإلكتروني: [TO FILL: اسم مزود إرسال البريد، مثل Brevo أو Resend، وبلده] لإرسال رموز التأكيد واستعادة كلمة السر.',
        '• Expo (الولايات المتحدة)، ومن خلاله Apple وGoogle: إيصال تنبيهات الصقيع إلى هاتفك.',
        '• Cloudflare: استضافة موقع بيدر على الإنترنت.',
        '• Open-Meteo ومعهد الأرصاد النرويجي MET Norway: الطقس. نرسل إليهما موقعاً مقرّباً (نحو 1 كم في التطبيق، ونحو 10 كم في تنبيه الصقيع) دون اسمك أو رقمك. ولرسم أرضك بالأبعاد الثلاثية يُرسل التطبيق إلى Open-Meteo نقاطاً حول أرضك لمعرفة ارتفاعها.',
      ],
    },
    {
      heading: '6. نقل البيانات خارج بلدك',
      body: [
        'تُحفظ بياناتك في أيرلندا، وتُرسل الأسئلة وصور التشخيص إلى الولايات المتحدة، وقد يمر بعضها بمزودين في بلدان أخرى كما في القسم السابق. يعني ذلك أن بياناتك تُنقل خارج بلدك (مثل السعودية أو سوريا أو مصر). نفعل ذلك لأن تشغيل الخدمة يحتاجه، ونختار مزودين يلتزمون بحماية البيانات.',
        'الضمانات المعتمدة لهذا النقل: [TO FILL: الأساس النظامي والضمانات، مثل البنود التعاقدية مع كل مزود، بحسب نظام كل بلد].',
      ],
    },
    {
      heading: '7. كم نحتفظ ببياناتك',
      body: [
        '• حسابك وسجلاتك: ما دام حسابك قائماً. يمكنك حذف أي سجل أو صورة أو تشخيص أو سؤال بنفسك متى شئت.',
        '• بصمة رقم الهاتف لرموز التحقق: 24 ساعة.',
        '• رموز إشعارات الهاتف: حتى تحذف التطبيق أو حسابك (تُحذف تلقائياً إذا لم يعد الهاتف يستقبلها).',
        '• سجل الأمان: [TO FILL: مدة الاحتفاظ بسجل الأمان].',
        '• النسخ الاحتياطية لدى مزود الاستضافة: [TO FILL: مدة بقاء البيانات المحذوفة في النسخ الاحتياطية].',
        '• الحسابات غير النشطة: [TO FILL: هل تُحذف بعد مدة، وما هي].',
        '• ما يحتفظ به Anthropic من الأسئلة والصور: [TO FILL: مدة الاحتفاظ لدى Anthropic بحسب شروط حسابكم].',
      ],
    },
    {
      heading: '8. حذف حسابك',
      body: [
        'من «حسابي» ← «حذف الحساب»، اكتب «حذف» ثم أكّد. يحذف التطبيق أولاً ملفاتك (صور الأرض، وصور التشخيص، ووثائق التوثيق)، ثم حسابك وكل ما يتبعه: ملفك، وأراضيك ونقاطها، وحيواناتك وسجلاتها، ومداجنك، وحساباتي، والتشخيصات، والأسئلة، وطلباتك ورسائلها، ورموز الإشعارات. ثم تُمسح النسخة المحفوظة على جهازك.',
        'ما يبقى بعد الحذف: سطر في سجل الأمان يذكر أن الحساب حُذف (مع رقم الحساب الداخلي). وإن كنت مختصاً تبقى الطلبات التي قبلتها عند أصحابها، وتبقى رسائلك فيها وما أضفته إلى سجلات حيواناتهم دون اسمك.',
        'لا يمكن التراجع عن الحذف.',
      ],
    },
    {
      heading: '9. حقوقك',
      body: [
        'بحسب نظام حماية البيانات الشخصية في المملكة العربية السعودية والأنظمة المشابهة في البلدان التي نخدمها، يحق لك:',
        '• أن تعرف كيف نجمع بياناتك ونستخدمها (وهذا ما تشرحه هذه السياسة).',
        '• أن تطّلع على بياناتك وتحصل على نسخة منها.',
        '• أن تصحح بياناتك: تستطيع تعديل اسمك ومكانك ونشاطاتك ورقم التواصل من «حسابي». ولتغيير رقم الدخول أو البريد راسلنا.',
        '• أن تطلب حذف بياناتك: تستطيع ذلك بنفسك من التطبيق، أو بمراسلتنا.',
        '• أن تسحب موافقتك متى شئت، بإيقاف الإذن (الموقع، الإشعارات، الميكروفون، الكاميرا) من إعدادات هاتفك، أو بحذف حسابك.',
        '• أن تقدّم شكوى إلى الجهة المختصة بحماية البيانات في بلدك، وفي السعودية هي الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا).',
        'لطلب نسخة من بياناتك أو أي حق آخر راسلنا على [TO FILL: بريد طلبات الخصوصية]، وسنرد خلال [TO FILL: مدة الرد].',
      ],
    },
    {
      heading: '10. الأطفال',
      body: [
        'بيدر موجّه للبالغين، ولا يُسمح بإنشاء حساب لمن هم دون [TO FILL: الحد الأدنى للعمر، مثل 18 سنة]. إذا علمنا أن حساباً يعود لطفل نحذفه.',
      ],
    },
    {
      heading: '11. كيف نحمي بياناتك',
      body: [
        '• كل جدول في قاعدة البيانات مغلق افتراضياً، ولا يصل أحد إلى سجل إلا بقاعدة صريحة تسمح له (مثل: صاحب السجل فقط).',
        '• الصور والوثائق في مخازن خاصة غير عامة، كل مستخدم في مجلده، وتُعرض بروابط مؤقتة.',
        '• الاتصال مشفّر، وجلسة الدخول محفوظة في خزنة الهاتف المشفّرة، ويخرج التطبيق تلقائياً بعد بقائه في الخلفية مدة طويلة.',
        '• مفاتيح الخدمات الخارجية (مثل الذكاء الاصطناعي والرسائل) على الخادم فقط، لا في التطبيق.',
        'لا يوجد نظام آمن تماماً. إن حدث تسريب يمس بياناتك فسنبلغك والجهات المختصة كما يتطلب النظام.',
      ],
    },
    {
      heading: '12. التغييرات على هذه السياسة',
      body: [
        'قد نحدّث هذه السياسة حين نضيف ميزة أو يتغير مزود. سنغيّر تاريخ السريان أعلاه، وإن كان التغيير مهماً فسنعلمك داخل التطبيق قبل سريانه.',
      ],
    },
    {
      heading: '13. تواصل معنا',
      body: ['[TO FILL: بريد إلكتروني ووسيلة تواصل أخرى لأسئلة الخصوصية]'],
    },
  ],
};

// ------------------------------------------------------------------ privacy (English)
const privacyEn: LegalDoc = {
  title: 'Privacy Policy',
  updated: 'Effective date: [TO FILL: effective date]',
  intro: [
    'This policy explains in plain words what data the Baydar app and website collect, why, who sees it, where it is kept, and how you delete it. The Arabic version is the main version.',
    'Baydar has no ads and no tracking or analytics tools, and we do not share your data with advertisers.',
  ],
  sections: [
    {
      heading: '1. Who is responsible for your data',
      body: [
        'The controller of your data is [TO FILL: legal entity name], registered in [TO FILL: country of registration] under number [TO FILL: commercial or company registration number], at [TO FILL: postal address].',
        'For any question or request about your data: [TO FILL: email address for privacy requests].',
      ],
    },
    {
      heading: '2. What we collect and why',
      body: [
        'Account: your name, your phone number or email address (to sign in), your password (stored encrypted; we cannot see it), your country, governorate and village if you enter it, and what you do (crops, livestock, poultry) or your profession. We use these to run your account, show you only what fits you, and route your requests to specialists in your area.',
        'Contact number (optional): if you sign up by email you can add a number that a vet or agronomist sees only after accepting your request.',
        'Specialists (vets and agronomists): the syndicate or licence number you send for verification, your verification status, and whether you are available for requests. The system also has a closed private store for verification documents, if any are sent.',
        'Farm records: your fields (name, area, irrigation, soil tests, past and current crops), animals and their records (vaccinations, treatments, births, milk…), poultry houses, their daily log and hatching batches. We keep them so you can see them and get fitting reminders and advice.',
        'Location: we read your location only when you tap to set the location of a field or poultry house, with "while using the app" permission only. We never track you in the background. The location is saved with your field. In "land scan", the corner points and marks you place are saved (coordinates, altitude, accuracy and your note), with any photos you attach.',
        'Farm money (costs and income): the amounts, categories and notes you enter. This is yours alone: not even Baydar administrators can read it.',
        'Requests to specialists and messages: the description of the problem, whether it is urgent, the animal or field it concerns, your governorate and village, messages between you and the specialist, and your rating after it is closed.',
        'Photo diagnosis: the photo you take of a plant, animal or bird, the type you choose, your note, and the result. The app shrinks the photo and re-saves it as a new JPEG before sending it.',
        '"Ask Baydar": the text of your question and the answer, and whether you asked by voice.',
        'Alerts: if you allow notifications we store your phone\'s push token (up to 5 phones per account) to send frost alerts, and your choice to turn them on or off. Ordinary reminders are scheduled on your phone itself.',
        'Verification codes: when you sign in by phone we keep a salted fingerprint (hash) of the number, not the number itself, for 24 hours only, to tell whether a request is a resend.',
        'Security log: we record some important events such as account creation and deletion, request acceptance, and administrator decisions on verification and suspension, to protect the service and prevent abuse.',
        'Technical logs: the hosting services we use may record technical information such as IP address and request time in their own operating logs. Our server programs do not write your photos, questions or number to their logs.',
      ],
    },
    {
      heading: '3. What is stored on your device',
      body: [
        '• Your sign-in session: in the phone\'s encrypted keychain (Keychain or Keystore), or in your browser on the website.',
        '• A copy of your data and changes not yet sent, so the app works offline. Wiped when you sign out or delete your account.',
        '• Reminder settings and your own reminders, the last weather fetched, and the country you picked on the homepage.',
        '• On the website: your browser keeps the site\'s own files so it opens offline; your personal data is not kept there.',
      ],
    },
    {
      heading: '4. Who can see your data',
      body: [
        '• You: all of your data.',
        '• Specialists: an open request is visible to verified specialists of the requested kind in your country (and your governorate, if you set one). Once a specialist accepts your request, they see your name and number and the record of the animal or field linked to it, including the field\'s location, points and photos, and can add a treatment or vaccination to the animal\'s record. You see their name and number.',
        '• Baydar administrators: can view accounts, farm records, requests, messages and verification documents, for support, verification and preventing abuse. They cannot read your farm money, photo diagnoses or "Ask Baydar" questions.',
        '• Nobody else within the app.',
      ],
    },
    {
      heading: '5. Providers that process your data for us',
      body: [
        'We use providers to run the service, and each processes only what it needs:',
        '• Supabase: hosts the database, files, sign-in and server functions. The servers are in Ireland (European Union).',
        '• Anthropic (United States): the Claude AI model. We send it the diagnosis photo with the type, your note, your governorate and the month, or the text of your question with your country, governorate, kind of activity and today\'s date. We do not send your name, number or email.',
        '• Speech-to-text: when you ask by voice, your device or browser turns your speech into text and may send the audio to its provider for this: Google on Android and in Chrome, Apple on iPhone and in Safari. Baydar does not receive your voice, only the text. Answers read aloud are spoken by your device itself.',
        '• Meta (WhatsApp) and Infobip (SMS): deliver your verification code when you sign in by phone.',
        '• Email provider: [TO FILL: name and country of the email sending provider, e.g. Brevo or Resend], to send confirmation and password-reset codes.',
        '• Expo (United States), and through it Apple and Google: deliver frost alerts to your phone.',
        '• Cloudflare: hosts the Baydar website.',
        '• Open-Meteo and the Norwegian Meteorological Institute (MET Norway): weather. We send them a rounded location (about 1 km in the app, about 10 km for frost alerts) without your name or number. To draw your field in 3D, the app also sends Open-Meteo points around your field to look up their elevation.',
      ],
    },
    {
      heading: '6. Transfers outside your country',
      body: [
        'Your data is stored in Ireland, questions and diagnosis photos are sent to the United States, and some data may pass through providers in other countries as listed above. This means your data is transferred outside your country (for example Saudi Arabia, Syria or Egypt). We do this because running the service requires it, and we choose providers that commit to protecting data.',
        'Safeguards for these transfers: [TO FILL: legal basis and safeguards, such as contractual clauses with each provider, as each country\'s law requires].',
      ],
    },
    {
      heading: '7. How long we keep your data',
      body: [
        '• Your account and records: for as long as your account exists. You can delete any record, photo, diagnosis or question yourself at any time.',
        '• Phone-number fingerprint for verification codes: 24 hours.',
        '• Phone push tokens: until you remove the app or your account (they are removed automatically when the phone stops receiving).',
        '• Security log: [TO FILL: retention period for the security log].',
        '• Backups held by the hosting provider: [TO FILL: how long deleted data remains in backups].',
        '• Inactive accounts: [TO FILL: whether they are deleted after a period, and which].',
        '• What Anthropic keeps of questions and photos: [TO FILL: Anthropic\'s retention period under your account terms].',
      ],
    },
    {
      heading: '8. Deleting your account',
      body: [
        'Go to "My account" → "Delete account", type the confirmation word, and confirm. The app first deletes your files (field photos, diagnosis photos, verification documents), then your account and everything that belongs to it: your profile, fields and their points, animals and their records, poultry houses, farm money, diagnoses, questions, your requests and their messages, and push tokens. The copy kept on your device is then wiped.',
        'What remains after deletion: one line in the security log saying the account was deleted (with the internal account number). If you are a specialist, requests you accepted stay with their owners, and your messages in them and what you added to their animals\' records stay without your name.',
        'Deletion cannot be undone.',
      ],
    },
    {
      heading: '9. Your rights',
      body: [
        'Under Saudi Arabia\'s Personal Data Protection Law and similar laws in the countries we serve, you have the right:',
        '• To know how we collect and use your data (which this policy explains).',
        '• To access your data and get a copy of it.',
        '• To correct your data: you can edit your name, place, activities and contact number in "My account". To change the phone number or email you sign in with, contact us.',
        '• To ask for your data to be deleted: you can do it yourself in the app, or by contacting us.',
        '• To withdraw your consent at any time, by turning off a permission (location, notifications, microphone, camera) in your phone\'s settings, or by deleting your account.',
        '• To complain to the data protection authority in your country; in Saudi Arabia this is the Saudi Data and Artificial Intelligence Authority (SDAIA).',
        'To ask for a copy of your data or any other right, write to [TO FILL: privacy request email]. We will reply within [TO FILL: response time].',
      ],
    },
    {
      heading: '10. Children',
      body: [
        'Baydar is meant for adults, and people under [TO FILL: minimum age, e.g. 18] may not create an account. If we learn that an account belongs to a child, we delete it.',
      ],
    },
    {
      heading: '11. How we protect your data',
      body: [
        '• Every database table is closed by default: nobody reaches a record unless an explicit rule allows it (for example, "the owner only").',
        '• Photos and documents are in private, non-public stores, each user in their own folder, and are shown through short-lived links.',
        '• Connections are encrypted, your session is kept in the phone\'s encrypted keychain, and the app signs out automatically after a long time in the background.',
        '• Keys for outside services (such as the AI and messaging) are kept on the server only, never in the app.',
        'No system is perfectly secure. If a breach affects your data, we will notify you and the authorities as the law requires.',
      ],
    },
    {
      heading: '12. Changes to this policy',
      body: [
        'We may update this policy when we add a feature or change a provider. We will change the effective date above and, if the change is significant, tell you in the app before it takes effect.',
      ],
    },
    {
      heading: '13. Contact us',
      body: ['[TO FILL: email address and one other contact channel for privacy questions]'],
    },
  ],
};

// ------------------------------------------------------------------ terms (Arabic)
const termsAr: LegalDoc = {
  title: 'شروط الاستخدام',
  updated: 'تاريخ السريان: [TO FILL: تاريخ السريان]',
  intro: [
    'هذه شروط استخدام تطبيق وموقع «بيدر» الذي تقدمه [TO FILL: الاسم القانوني للجهة]. بإنشائك حساباً توافق عليها وعلى سياسة الخصوصية.',
  ],
  sections: [
    {
      heading: '1. ما هو بيدر',
      body: [
        'بيدر أداة لمساعدة المزارعين ومربي المواشي والدواجن: تسجيل الأراضي والحيوانات والمداجن والمصاريف والدخل، والتذكيرات وتنبيهات الصقيع، والطقس، وتشخيص الصور، و«اسأل بيدر»، وطلب طبيب بيطري أو مهندس زراعي موثّق في منطقتك.',
        'قد نضيف ميزات أو نغيّرها أو نوقفها. وقد نضع حداً يومياً لبعض الميزات مثل تشخيص الصور والأسئلة.',
      ],
    },
    {
      heading: '2. حسابك',
      body: [
        '• يجب أن يكون عمرك [TO FILL: الحد الأدنى للعمر، مثل 18 سنة] أو أكثر.',
        '• اكتب معلومات صحيحة، والحساب لشخص واحد.',
        '• حافظ على كلمة السر، ولا تشارك رمز التحقق مع أحد. أنت مسؤول عما يحدث من حسابك.',
        '• المختصون: يجب أن تكون مرخّصاً فعلاً، وأن ترسل رقم بطاقة نقابة أو ترخيص صحيحاً. نراجع الحسابات المهنية قبل تفعيلها، ولنا رفض التوثيق أو سحبه.',
        '• تستطيع حذف حسابك متى شئت من «حسابي».',
      ],
    },
    {
      heading: '3. الاستخدام المقبول',
      body: [
        'لا يجوز لك:',
        '• انتحال شخصية أحد، أو ادعاء صفة مهنية لا تملكها.',
        '• إرسال محتوى مسيء أو مضلل أو غير قانوني، أو إزعاج المختصين أو المزارعين.',
        '• محاولة الوصول إلى بيانات غيرك، أو تعطيل الخدمة، أو تجاوز الحدود اليومية، أو استخدام برامج آلية.',
        '• استخدام أرقام التواصل التي تظهر بعد قبول الطلب لغير غرض الطلب.',
        'يحق لنا إيقاف أي حساب يخالف هذه الشروط.',
      ],
    },
    {
      heading: '4. نصائح بيدر والذكاء الاصطناعي إرشادية',
      body: [
        'أجوبة «اسأل بيدر» ونتائج تشخيص الصور يكتبها نموذج ذكاء اصطناعي، وقد تكون خاطئة أو ناقصة. وكذلك التذكيرات والنصائح والطقس وتنبيهات الصقيع تقديرية.',
        'هي إرشاد عام، وليست تشخيصاً ولا وصفة ولا استشارة مهنية من طبيب بيطري أو مهندس زراعي. لا تعتمد عليها وحدها في قرار قد يضر حيواناتك أو محصولك أو صحتك. اتبع دائماً نشرة المنتج في الجرعات، واطلب مختصاً عند الشك. وإن اشتبهت بمرض معدٍ يجب الإبلاغ عنه فأبلغ الجهات البيطرية المختصة.',
      ],
    },
    {
      heading: '5. المختصون',
      body: [
        'يربطك بيدر بالأطباء البيطريين والمهندسين الزراعيين، لكنهم ليسوا موظفين لدينا. ما يقدمه المختص من رأي أو علاج، وأي اتفاق أو أجر بينك وبينه، مسؤوليته وأمر بينكما. التوثيق يعني أننا راجعنا رقم الترخيص، ولا يعني أننا نضمن عمله.',
      ],
    },
    {
      heading: '6. محتواك',
      body: [
        'ما تُدخله من سجلات وصور ورسائل يبقى لك. تمنحنا إذناً بحفظه ومعالجته وإرساله إلى المزودين المذكورين في سياسة الخصوصية، بالقدر اللازم لتشغيل الخدمة لك فقط. أنت مسؤول عن أن يكون لك حق رفع ما ترفعه.',
      ],
    },
    {
      heading: '7. حدود المسؤولية',
      body: [
        'نقدم بيدر «كما هو». نجتهد ليعمل دائماً وبدقة، لكننا لا نضمن خلوه من الأخطاء أو الانقطاع أو فقدان البيانات.',
        'إلى أقصى حد يسمح به النظام، لا نتحمل المسؤولية عن أي خسارة في المحصول أو الحيوانات أو المال تنتج عن الاعتماد على نصائح التطبيق أو أجوبة الذكاء الاصطناعي أو الطقس أو عن عمل المختصين. لا يحد هذا من أي حق لا يجوز تقييده نظاماً.',
        '[TO FILL: أي سقف للتعويض أو استثناءات يقررها المحامي]',
      ],
    },
    {
      heading: '8. التغييرات',
      body: [
        'قد نعدّل هذه الشروط. سنغير تاريخ السريان، ونعلمك داخل التطبيق إن كان التغيير مهماً. استمرارك في الاستخدام بعد ذلك يعني موافقتك.',
      ],
    },
    {
      heading: '9. النظام الحاكم',
      body: [
        'تخضع هذه الشروط لأنظمة [TO FILL: البلد أو النظام الحاكم]، وتختص بالنزاعات [TO FILL: الجهة القضائية أو طريقة حل النزاعات].',
      ],
    },
    {
      heading: '10. تواصل معنا',
      body: ['[TO FILL: بريد إلكتروني للتواصل]'],
    },
  ],
};

// ------------------------------------------------------------------ terms (English)
const termsEn: LegalDoc = {
  title: 'Terms of Use',
  updated: 'Effective date: [TO FILL: effective date]',
  intro: [
    'These are the terms for the Baydar app and website, provided by [TO FILL: legal entity name]. By creating an account you agree to them and to the privacy policy. The Arabic version is the main version.',
  ],
  sections: [
    {
      heading: '1. What Baydar is',
      body: [
        'Baydar is a tool for farmers and livestock and poultry keepers: records of fields, animals, poultry houses, costs and income; reminders and frost alerts; weather; photo diagnosis; "Ask Baydar"; and requests to a verified vet or agronomist in your area.',
        'We may add, change or stop features, and may set daily limits on some, such as photo diagnosis and questions.',
      ],
    },
    {
      heading: '2. Your account',
      body: [
        '• You must be [TO FILL: minimum age, e.g. 18] or older.',
        '• Give accurate information; an account is for one person.',
        '• Keep your password safe and never share a verification code. You are responsible for what happens through your account.',
        '• Specialists: you must actually be licensed and send a valid syndicate or licence number. We review professional accounts before activating them and may refuse or withdraw verification.',
        '• You can delete your account at any time from "My account".',
      ],
    },
    {
      heading: '3. Acceptable use',
      body: [
        'You must not:',
        '• Impersonate anyone or claim a professional status you do not have.',
        '• Send abusive, misleading or illegal content, or harass specialists or farmers.',
        '• Try to reach other people\'s data, disrupt the service, get around daily limits, or use automated programs.',
        '• Use the contact numbers shown after a request is accepted for anything other than that request.',
        'We may suspend any account that breaks these terms.',
      ],
    },
    {
      heading: '4. Baydar\'s advice and AI answers are guidance only',
      body: [
        '"Ask Baydar" answers and photo diagnosis results are written by an AI model and may be wrong or incomplete. Reminders, tips, weather and frost alerts are estimates too.',
        'They are general guidance, not a diagnosis, prescription, or professional advice from a vet or agronomist. Do not rely on them alone for a decision that could harm your animals, crops or health. Always follow the product label for doses, and ask a specialist when in doubt. If you suspect a notifiable disease, inform the veterinary authorities.',
      ],
    },
    {
      heading: '5. Specialists',
      body: [
        'Baydar connects you with vets and agronomists, but they are not our employees. Any opinion or treatment a specialist gives, and any agreement or fee between you, is their responsibility and a matter between you. Verification means we reviewed their licence number; it does not mean we guarantee their work.',
      ],
    },
    {
      heading: '6. Your content',
      body: [
        'The records, photos and messages you enter remain yours. You allow us to store, process and send them to the providers listed in the privacy policy, only as needed to run the service for you. You are responsible for having the right to upload what you upload.',
      ],
    },
    {
      heading: '7. Limits of liability',
      body: [
        'We provide Baydar "as is". We work to keep it available and accurate, but we do not guarantee it is free of errors, interruptions or data loss.',
        'To the fullest extent the law allows, we are not liable for any loss of crops, animals or money resulting from relying on the app\'s tips, AI answers or weather, or from the work of specialists. This does not limit any right that the law does not allow to be limited.',
        '[TO FILL: any liability cap or exceptions decided with your lawyer]',
      ],
    },
    {
      heading: '8. Changes',
      body: [
        'We may change these terms. We will update the effective date and tell you in the app if the change is significant. Continuing to use Baydar afterwards means you accept the change.',
      ],
    },
    {
      heading: '9. Governing law',
      body: [
        'These terms are governed by the laws of [TO FILL: governing country or law], and disputes go to [TO FILL: courts or dispute resolution method].',
      ],
    },
    {
      heading: '10. Contact us',
      body: ['[TO FILL: contact email]'],
    },
  ],
};

export const PRIVACY: Record<Lang, LegalDoc> = { ar: privacyAr, en: privacyEn };
export const TERMS: Record<Lang, LegalDoc> = { ar: termsAr, en: termsEn };
