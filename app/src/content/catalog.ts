/**
 * Every kind of planting in Baydar, grouped as FAO's Indicative Crop Classification (ICC 1.1, World Programme for
 * the Census of Agriculture 2020), the grouping the agriculture ministries of the region use in their censuses:
 *   1 cereals · 2 vegetables and melons · 3 fruits and nuts · 4 oilseed crops and oleaginous fruits (olive)
 *   5 root and tuber crops · 6 stimulant, spice and aromatic crops · 7 leguminous crops · 8 sugar crops
 *   9 other crops: 9.1 fodder · 9.2 fibre · 9.3 medicinal · 9.5 flowers · 9.6 tobacco
 * The farmer picks a type of planting; a seller picks a type, then ticks the items and gives a price for each.
 *
 * `cycle` is the usual time from sowing or planting to the first harvest (for trees: to the first crop) for a
 * typical farm in the region (FAO ECOCROP, ministry extension bulletins). Varieties and climate change it.
 * `guide` links an item to the detailed guide (plants.ts) or to the field-crop calendar on the land page (crops.ts).
 */
export type CropType =
  | 'cereal' | 'veg' | 'fruit' | 'oilseed' | 'root' | 'spice' | 'legume' | 'sugar'
  | 'fodder' | 'fibre' | 'medicinal' | 'flower' | 'tobacco';

/** What a seller sells of a plant. */
export type Form = 'seed' | 'seedling' | 'bulb' | 'tuber' | 'cutting' | 'sapling' | 'offshoot';

export const FORMS: Record<Form, { name: string; unit: string; units: string[] }> = {
  seed: { name: 'بذور', unit: 'كغ', units: ['كغ', 'ظرف', '100 غ', 'علبة'] },
  seedling: { name: 'أشتال', unit: 'شتلة', units: ['شتلة', 'صينية', '100 شتلة'] },
  bulb: { name: 'أبصال', unit: 'كغ', units: ['كغ', 'بصلة', '10 أبصال'] },
  tuber: { name: 'تقاوي (درنات)', unit: 'كغ', units: ['كغ', 'كيس 25 كغ', 'كيس 50 كغ'] },
  cutting: { name: 'عُقَل', unit: 'عُقلة', units: ['عُقلة', '100 عُقلة'] },
  sapling: { name: 'غراس (أشجار)', unit: 'غرسة', units: ['غرسة'] },
  offshoot: { name: 'فسائل', unit: 'فسيلة', units: ['فسيلة'] },
};

export const TYPES: { id: CropType; name: string; emoji: string; icc: string; examples: string }[] = [
  { id: 'cereal', name: 'حبوب (حنطة وشعير وذرة)', emoji: '🌾', icc: '1', examples: 'قمح، شعير، ذرة، أرز' },
  { id: 'veg', name: 'خضار', emoji: '🍅', icc: '2', examples: 'بندورة، خيار، بصل، بطيخ' },
  { id: 'fruit', name: 'فواكه ونخيل ومكسرات', emoji: '🍎', icc: '3', examples: 'تفاح، عنب، حمضيات، نخيل، لوز' },
  { id: 'oilseed', name: 'زيتون وبذور زيتية', emoji: '🫒', icc: '4', examples: 'زيتون، سمسم، عباد الشمس' },
  { id: 'root', name: 'درنات (بطاطا وغيرها)', emoji: '🥔', icc: '5', examples: 'بطاطا، بطاطا حلوة، قلقاس' },
  { id: 'spice', name: 'بن وشاي وبهارات وعطريات', emoji: '☕', icc: '6', examples: 'بن، كمون، يانسون، نعناع' },
  { id: 'legume', name: 'بقوليات', emoji: '🫘', icc: '7', examples: 'عدس، حمص، فول، فاصولياء' },
  { id: 'sugar', name: 'محاصيل سكرية', emoji: '🍬', icc: '8', examples: 'شوندر سكري، قصب السكر' },
  { id: 'fodder', name: 'أعلاف ومراعٍ', emoji: '🐑', icc: '9.1', examples: 'برسيم، شعير علفي، رودس' },
  { id: 'fibre', name: 'محاصيل ألياف', emoji: '🧶', icc: '9.2', examples: 'قطن' },
  { id: 'medicinal', name: 'نباتات طبية', emoji: '🌼', icc: '9.3', examples: 'بابونج، خزامى، صبر' },
  { id: 'flower', name: 'زهور وورود ونباتات زينة', emoji: '🌹', icc: '9.5', examples: 'ورد، قرنفل، توليب، ياسمين' },
  { id: 'tobacco', name: 'تبغ', emoji: '🍂', icc: '9.6', examples: 'تبغ' },
];
export const typeOf = (id: CropType) => TYPES.find((t) => t.id === id)!;

export type CatalogItem = {
  code: string;
  name: string;
  type: CropType;
  forms: Form[];
  cycle: string;
  guide?: `plant:${string}` | `crop:${string}`;
};

const I = (code: string, name: string, type: CropType, forms: Form[], cycle: string, guide?: CatalogItem['guide']): CatalogItem =>
  ({ code, name, type, forms, cycle, ...(guide ? { guide } : {}) });

export const CATALOG: CatalogItem[] = [
  // 1 Cereals
  I('wheat', 'قمح (حنطة)', 'cereal', ['seed'], '150–200 يوماً (يُزرع في الخريف ويُحصد في أول الصيف)', 'crop:wheat'),
  I('barley', 'شعير', 'cereal', ['seed'], '120–160 يوماً', 'crop:barley'),
  I('corn', 'ذرة صفراء وذرة حلوة', 'cereal', ['seed'], '90–120 يوماً للحب، 70–90 يوماً للذرة الحلوة', 'plant:corn'),
  I('rice', 'أرز', 'cereal', ['seed', 'seedling'], '120–150 يوماً'),
  I('sorghum_grain', 'ذرة بيضاء (رفيعة) للحب', 'cereal', ['seed'], '100–120 يوماً'),
  I('oats', 'شوفان', 'cereal', ['seed'], '120–150 يوماً'),
  I('millet', 'دخن', 'cereal', ['seed'], '70–100 يوم'),

  // 2 Vegetables and melons
  I('tomato', 'طماطم (بندورة)', 'veg', ['seed', 'seedling'], '60–80 يوماً من الشتل حتى أول قطفة', 'plant:tomato'),
  I('cucumber', 'خيار', 'veg', ['seed', 'seedling'], '45–60 يوماً حتى أول قطفة', 'plant:cucumber'),
  I('armenian_cucumber', 'قثاء (فقوس، مقتي)', 'veg', ['seed'], '50–65 يوماً حتى أول قطفة'),
  I('pepper', 'فلفل حلو وحار', 'veg', ['seed', 'seedling'], '70–90 يوماً من الشتل', 'plant:pepper'),
  I('eggplant', 'باذنجان', 'veg', ['seed', 'seedling'], '70–90 يوماً من الشتل', 'plant:eggplant'),
  I('zucchini', 'كوسا', 'veg', ['seed', 'seedling'], '40–55 يوماً حتى أول قطفة', 'plant:zucchini'),
  I('pumpkin', 'قرع (يقطين)', 'veg', ['seed'], '90–120 يوماً'),
  I('watermelon', 'بطيخ (جبس)', 'veg', ['seed', 'seedling'], '80–100 يوم', 'plant:watermelon'),
  I('melon', 'شمام (بطيخ أصفر)', 'veg', ['seed', 'seedling'], '80–100 يوم', 'plant:melon'),
  I('okra', 'بامية', 'veg', ['seed'], '50–60 يوماً حتى أول قطفة', 'plant:okra'),
  I('molokhia', 'ملوخية', 'veg', ['seed'], '40–60 يوماً حتى أول حشة', 'plant:molokhia'),
  I('onion', 'بصل', 'veg', ['seed', 'seedling', 'bulb'], '120–170 يوماً للبصل اليابس', 'plant:onion'),
  I('garlic', 'ثوم', 'veg', ['bulb'], '150–210 يوماً', 'plant:garlic'),
  I('leek', 'كراث', 'veg', ['seed', 'seedling'], '120–150 يوماً'),
  I('carrot', 'جزر', 'veg', ['seed'], '90–120 يوماً', 'plant:carrot'),
  I('radish', 'فجل', 'veg', ['seed'], '25–45 يوماً'),
  I('beetroot', 'شوندر أحمر (بنجر)', 'veg', ['seed'], '60–80 يوماً'),
  I('turnip', 'لفت', 'veg', ['seed'], '50–70 يوماً'),
  I('lettuce', 'خس', 'veg', ['seed', 'seedling'], '60–85 يوماً', 'plant:lettuce'),
  I('cabbage', 'ملفوف (كرنب)', 'veg', ['seed', 'seedling'], '90–120 يوماً من الشتل', 'plant:cabbage'),
  I('cauliflower', 'قرنبيط (زهرة)', 'veg', ['seed', 'seedling'], '80–100 يوم من الشتل', 'plant:cabbage'),
  I('broccoli', 'بروكلي', 'veg', ['seed', 'seedling'], '70–90 يوماً من الشتل'),
  I('spinach', 'سبانخ وسلق', 'veg', ['seed'], '40–50 يوماً', 'plant:spinach'),
  I('parsley', 'بقدونس', 'veg', ['seed', 'seedling'], '70–90 يوماً حتى أول حشة'),
  I('coriander_leaf', 'كزبرة خضراء', 'veg', ['seed'], '40–50 يوماً'),
  I('dill', 'شبت', 'veg', ['seed'], '40–60 يوماً'),
  I('rocket', 'جرجير', 'veg', ['seed'], '30–40 يوماً'),
  I('purslane', 'بقلة (فرفحينة)', 'veg', ['seed'], '30–40 يوماً'),
  I('celery', 'كرفس', 'veg', ['seed', 'seedling'], '100–130 يوماً من الشتل'),
  I('artichoke', 'أرضي شوكي (خرشوف)', 'veg', ['seedling', 'offshoot'], 'يعطي في الربيع التالي، ويعمّر 4–5 سنوات'),

  // 3 Fruits and nuts
  I('apple', 'تفاح', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–5 سنوات من الغرس', 'crop:apple'),
  I('pear', 'إجاص (كمثرى)', 'fruit', ['sapling'], 'يبدأ الحمل بعد 4–6 سنوات'),
  I('quince', 'سفرجل', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–4 سنوات'),
  I('apricot', 'مشمش', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–4 سنوات', 'plant:apricot'),
  I('peach', 'دراق (خوخ) ونكتارين', 'fruit', ['sapling'], 'يبدأ الحمل بعد 2–3 سنوات', 'plant:peach'),
  I('plum', 'خوخ (برقوق) وجانرك', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–4 سنوات', 'plant:plum'),
  I('cherry', 'كرز', 'fruit', ['sapling'], 'يبدأ الحمل بعد 4–5 سنوات', 'plant:cherry'),
  I('grape', 'عنب', 'fruit', ['sapling', 'cutting'], 'يبدأ الحمل بعد 2–3 سنوات', 'crop:grape'),
  I('fig', 'تين', 'fruit', ['sapling', 'cutting'], 'يبدأ الحمل بعد 2–3 سنوات', 'crop:fig'),
  I('pomegranate', 'رمان', 'fruit', ['sapling', 'cutting'], 'يبدأ الحمل بعد 2–3 سنوات', 'crop:pomegranate'),
  I('citrus', 'حمضيات (برتقال، ليمون، يوسفي)', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–4 سنوات', 'crop:citrus'),
  I('date_palm', 'نخيل التمر', 'fruit', ['offshoot', 'sapling'], 'يبدأ الحمل بعد 4–6 سنوات من الفسيلة', 'plant:date_palm'),
  I('mango', 'مانجو', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–5 سنوات (مطعّم)', 'plant:mango'),
  I('banana', 'موز', 'fruit', ['offshoot', 'seedling'], '9–12 شهراً حتى أول سباطة', 'plant:banana'),
  I('papaya', 'بابايا', 'fruit', ['seed', 'seedling'], '8–10 أشهر حتى أول ثمرة', 'plant:papaya'),
  I('guava', 'جوافة', 'fruit', ['sapling'], 'يبدأ الحمل بعد 2–3 سنوات', 'plant:guava'),
  I('avocado', 'أفوكادو', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–4 سنوات (مطعّم)', 'plant:avocado'),
  I('loquat', 'أكيدنيا (بشملة)', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–4 سنوات', 'plant:loquat'),
  I('persimmon', 'كاكا (خرما)', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–5 سنوات'),
  I('mulberry', 'توت', 'fruit', ['sapling', 'cutting'], 'يبدأ الحمل بعد 3–4 سنوات'),
  I('sidr', 'سدر (نبق)', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–4 سنوات', 'plant:sidr'),
  I('cactus_pear', 'تين شوكي (صبر) للثمر', 'fruit', ['cutting'], 'يبدأ الحمل بعد 2–3 سنوات من زرع الألواح'),
  I('strawberry', 'فراولة (فريز)', 'fruit', ['seedling'], '4–6 أشهر من الشتل حتى القطاف', 'plant:strawberry'),
  I('almond', 'لوز', 'fruit', ['sapling'], 'يبدأ الحمل بعد 3–4 سنوات', 'crop:almond'),
  I('pistachio', 'فستق حلبي', 'fruit', ['sapling'], 'يبدأ الحمل بعد 5–7 سنوات (مطعّم)', 'crop:pistachio'),
  I('walnut', 'جوز', 'fruit', ['sapling'], 'يبدأ الحمل بعد 4–6 سنوات (مطعّم)'),
  I('carob', 'خرنوب', 'fruit', ['sapling'], 'يبدأ الحمل بعد 6–8 سنوات'),

  // 4 Oilseed crops and oleaginous fruits
  I('olive', 'زيتون', 'oilseed', ['sapling'], 'يبدأ الحمل بعد 3–5 سنوات', 'crop:olive'),
  I('sesame', 'سمسم', 'oilseed', ['seed'], '90–120 يوماً'),
  I('sunflower', 'عباد الشمس (دوار الشمس)', 'oilseed', ['seed'], '90–120 يوماً'),
  I('peanut', 'فول سوداني', 'oilseed', ['seed'], '120–150 يوماً', 'plant:peanut'),
  I('soybean', 'فول الصويا', 'oilseed', ['seed'], '100–130 يوماً'),
  I('safflower', 'قرطم (عصفر)', 'oilseed', ['seed'], '120–150 يوماً'),
  I('canola', 'كانولا (سلجم)', 'oilseed', ['seed'], '150–180 يوماً (شتوي)'),
  I('flax', 'كتان (بذر الكتان)', 'oilseed', ['seed'], '100–120 يوم'),

  // 5 Root and tuber crops
  I('potato', 'بطاطا (بطاطس)', 'root', ['tuber'], '90–120 يوماً', 'plant:potato'),
  I('sweet_potato', 'بطاطا حلوة', 'root', ['cutting', 'tuber'], '120–150 يوماً'),
  I('taro', 'قلقاس', 'root', ['tuber'], '7–9 أشهر'),

  // 6 Stimulant, spice and aromatic crops
  I('coffee', 'بن عربي (خولاني)', 'spice', ['seedling'], 'يبدأ الحمل بعد 3–4 سنوات', 'plant:coffee'),
  I('tea', 'شاي', 'spice', ['seedling'], 'أول قطفة بعد نحو 3 سنوات', 'plant:tea'),
  I('hibiscus', 'كركديه', 'spice', ['seed', 'seedling'], '150–180 يوماً', 'plant:hibiscus'),
  I('cumin', 'كمون', 'spice', ['seed'], '100–120 يوم'),
  I('anise', 'يانسون', 'spice', ['seed'], '120–150 يوماً'),
  I('coriander_seed', 'كزبرة (للبذور)', 'spice', ['seed'], '90–110 أيام'),
  I('nigella', 'حبة البركة (الشونيز)', 'spice', ['seed'], '120–150 يوماً'),
  I('fennel', 'شمرة (شومر)', 'spice', ['seed'], '120–150 يوماً'),
  I('saffron', 'زعفران', 'spice', ['bulb'], 'يزهر في الخريف نفسه من الأبصال، ويعمّر 4–6 سنوات'),
  I('mint', 'نعناع وحبق (ريحان)', 'spice', ['seedling', 'cutting', 'seed'], '60–90 يوماً حتى أول حشة', 'plant:mint'),
  I('thyme', 'زعتر وميرمية وإكليل الجبل', 'spice', ['seedling', 'seed'], 'أول قطاف بعد 4–6 أشهر من الشتل', 'plant:thyme'),

  // 7 Leguminous crops
  I('lentil', 'عدس', 'legume', ['seed'], '120–150 يوماً', 'crop:lentil'),
  I('chickpea', 'حمص', 'legume', ['seed'], '100–140 يوماً', 'crop:chickpea'),
  I('fava', 'فول (باقلاء)', 'legume', ['seed'], '120–160 يوماً للحب اليابس، أبكر للأخضر', 'plant:fava'),
  I('peas', 'بازلاء (بسلة)', 'legume', ['seed'], '60–90 يوماً للأخضر', 'plant:peas'),
  I('beans', 'فاصولياء خضراء', 'legume', ['seed'], '50–70 يوماً للقرون الخضراء', 'plant:beans'),
  I('dry_beans', 'فاصولياء يابسة', 'legume', ['seed'], '90–120 يوماً'),
  I('cowpea', 'لوبياء', 'legume', ['seed'], '60–90 يوماً', 'plant:cowpea'),
  I('lupin', 'ترمس', 'legume', ['seed'], '150–180 يوماً'),
  I('fenugreek', 'حلبة', 'legume', ['seed'], '90–120 يوماً للبذور', 'plant:fenugreek'),

  // 8 Sugar crops
  I('sugar_beet', 'شوندر سكري (بنجر)', 'sugar', ['seed'], '180–210 أيام'),
  I('sugarcane', 'قصب السكر', 'sugar', ['cutting'], '12–18 شهراً'),

  // 9.1 Fodder
  I('alfalfa', 'برسيم حجازي (فصّة)', 'fodder', ['seed'], 'أول حشة بعد 60–70 يوماً، ثم كل 25–35 يوماً', 'plant:alfalfa'),
  I('berseem', 'برسيم مصري (بلدي)', 'fodder', ['seed'], 'أول حشة بعد نحو 60 يوماً', 'plant:berseem'),
  I('barley_forage', 'شعير علفي', 'fodder', ['seed'], '60–75 يوماً للحش أو الرعي', 'plant:barley_forage'),
  I('sorghum', 'ذرة رفيعة علفية وحشيشة السودان', 'fodder', ['seed'], 'أول حشة بعد 50–60 يوماً', 'plant:sorghum'),
  I('corn_silage', 'ذرة للسيلاج', 'fodder', ['seed'], '90–110 أيام'),
  I('rhodes', 'حشيشة الرودس', 'fodder', ['seed'], 'أول حشة بعد 60–75 يوماً', 'plant:rhodes'),
  I('vetch', 'بيقية (كرسنة)', 'fodder', ['seed'], 'تُحش خضراء عند الإزهار، أو 120–150 يوماً للحب', 'plant:vetch'),
  I('saltbush', 'قطف (رغل، أتريبلكس)', 'fodder', ['seedling'], 'يُرعى بعد نحو سنة', 'plant:saltbush'),
  I('cactus', 'تين شوكي علفي', 'fodder', ['cutting'], 'يُقطع بعد 2–3 سنوات', 'plant:cactus'),
  I('buffel', 'ثمام (حشيشة البافل)', 'fodder', ['seed'], 'يُرعى في الموسم الثاني', 'plant:buffel'),

  // 9.2 Fibre
  I('cotton', 'قطن', 'fibre', ['seed'], '150–180 يوماً', 'crop:cotton'),

  // 9.3 Medicinal
  I('chamomile', 'بابونج', 'medicinal', ['seed'], '60–90 يوماً حتى أول قطاف', 'plant:chamomile'),
  I('lavender', 'خزامى (لافندر)', 'medicinal', ['seedling', 'cutting'], 'تزهر جيداً من السنة الثانية'),
  I('aloe', 'صبر (ألوفيرا)', 'medicinal', ['offshoot'], 'تُقطع أوراقه بعد 18–24 شهراً'),

  // 9.5 Flowers and ornamentals
  I('taif_rose', 'الورد الطائفي (الدمشقي)', 'flower', ['seedling', 'cutting'], 'يُقطف من السنة الثانية أو الثالثة', 'plant:taif_rose'),
  I('garden_rose', 'ورد جوري (ورد الحدائق)', 'flower', ['seedling', 'cutting'], 'يزهر في الموسم الأول من الشتلة', 'plant:garden_rose'),
  I('jasmine', 'ياسمين وفل', 'flower', ['seedling', 'cutting'], 'يزهر في الموسم الأول أو الثاني', 'plant:jasmine'),
  I('bougainvillea', 'جهنمية (بوغنفيليا)', 'flower', ['seedling', 'cutting'], 'تزهر في الموسم الأول', 'plant:bougainvillea'),
  I('carnation', 'قرنفل', 'flower', ['seed', 'seedling', 'cutting'], '4–5 أشهر من الشتل حتى القطف'),
  I('gerbera', 'جربيرا', 'flower', ['seedling'], '3–4 أشهر من الشتل'),
  I('chrysanthemum', 'أقحوان (كريزانثيمم)', 'flower', ['seedling', 'cutting'], '3–4 أشهر'),
  I('tulip', 'توليب (خزامى هولندية)', 'flower', ['bulb'], '3–4 أشهر من زرع البصلة، ويحتاج شتاءً بارداً'),
  I('lily', 'زنبق (ليليوم)', 'flower', ['bulb'], '90–120 يوماً من البصلة'),
  I('gladiolus', 'دلبوث (غلاديولس)', 'flower', ['bulb'], '70–100 يوم من البصلة'),
  I('narcissus', 'نرجس', 'flower', ['bulb'], 'يزهر في الشتاء من أبصال الخريف'),
  I('iris', 'سوسن', 'flower', ['bulb'], 'يزهر في الربيع'),
  I('marigold', 'قطيفة (ماريغولد)', 'flower', ['seed', 'seedling'], '50–70 يوماً حتى الإزهار', 'plant:marigold'),
  I('winter_flowers', 'زهور شتوية (بتونيا، بنفسج، منثور)', 'flower', ['seed', 'seedling'], '60–90 يوماً حتى الإزهار', 'plant:winter_flowers'),
  I('ornamental_shrubs', 'شجيرات زينة (دفلى، غاردينيا، هيبسكس)', 'flower', ['seedling'], 'تُزرع شتلة جاهزة'),
  I('lawn', 'عشب أخضر (نجيل، ثيل)', 'flower', ['seed', 'cutting'], '4–8 أسابيع حتى يغطي الأرض'),

  // 9.6 Tobacco
  I('tobacco', 'تبغ (دخان)', 'tobacco', ['seed', 'seedling'], '60–90 يوماً من الشتل حتى القطف'),
];

export const itemByCode = (code: string) => CATALOG.find((c) => c.code === code);
export const itemsOfType = (t: CropType) => CATALOG.filter((c) => c.type === t);
export const formsText = (forms: Form[]) => forms.map((f) => FORMS[f].name).join('، ');
