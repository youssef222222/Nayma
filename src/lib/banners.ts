export interface Banner {
  id: string;
  gradient: string;
  quote: { fr: string; en: string; ar: string; ma: string };
  author: { fr: string; en: string; ar: string; ma: string };
}

export const BANNERS: Banner[] = [
  {
    id: 'sunrise',
    gradient: 'from-orange-400 via-pink-500 to-purple-600',
    quote: {
      fr: 'No pain, no gain',
      en: 'No pain, no gain',
      ar: 'لا ألم، لا فائدة',
      ma: 'Bla ta3ab, bla fayda',
    },
    author: { fr: '', en: '', ar: '', ma: '' },
  },
  {
    id: 'ocean',
    gradient: 'from-cyan-400 via-blue-500 to-indigo-600',
    quote: {
      fr: 'La discipline est le pont entre les buts et les accomplissements',
      en: 'Discipline is the bridge between goals and accomplishment',
      ar: 'الانضباط هو الجسر بين الأهداف والإنجاز',
      ma: 'L-discipline howa l-pont bin l-ahdaf w l-injaz',
    },
    author: { fr: 'Jim Rohn', en: 'Jim Rohn', ar: 'جيم رون', ma: 'Jim Rohn' },
  },
  {
    id: 'forest',
    gradient: 'from-emerald-400 via-teal-500 to-cyan-600',
    quote: {
      fr: 'Le succès est la somme de petits efforts répétés jour après jour',
      en: 'Success is the sum of small efforts repeated day in and day out',
      ar: 'النجاح هو مجموع جهود صغيرة تتكرر يوماً بعد يوم',
      ma: 'L-njah howa majmou3 dyal l-juhood sghar li kay-t3awdo nhar b nhar',
    },
    author: { fr: 'Robert Collier', en: 'Robert Collier', ar: 'روبرت كولير', ma: 'Robert Collier' },
  },
  {
    id: 'sunset',
    gradient: 'from-amber-400 via-orange-500 to-red-500',
    quote: {
      fr: 'Ne remettez pas à demain ce que vous pouvez faire aujourd\'hui',
      en: 'Don\'t put off till tomorrow what you can do today',
      ar: 'لا تؤجل عمل اليوم إلى الغد',
      ma: 'Ma t3zelsh lhdar dyal lyoum l-ghda',
    },
    author: { fr: 'Proverbe', en: 'Proverb', ar: 'مثل', ma: 'Mathal' },
  },
  {
    id: 'midnight',
    gradient: 'from-slate-700 via-slate-800 to-slate-900',
    quote: {
      fr: 'La qualité n\'est jamais un accident, c\'est toujours le résultat d\'un effort intelligent',
      en: 'Quality is never an accident; it is always the result of intelligent effort',
      ar: 'الجودة ليست صدفة أبداً، إنها دائماً نتيجة جهد ذكي',
      ma: 'L-jouda ma-kat-konch sudaafa, dima natija dyal juhood zaki',
    },
    author: { fr: 'John Ruskin', en: 'John Ruskin', ar: 'جون روسكن', ma: 'John Ruskin' },
  },
  {
    id: 'lavender',
    gradient: 'from-rose-400 via-fuchsia-500 to-pink-600',
    quote: {
      fr: 'Le seul moyen de faire du bon travail est d\'aimer ce que vous faites',
      en: 'The only way to do great work is to love what you do',
      ar: 'الطريقة الوحيدة للقيام بعمل عظيم هي أن تحب ما تفعله',
      ma: 'L-wasla l-w7ida bach t-dir khedma 3tima howa t-7eb dakchi li kat-dir',
    },
    author: { fr: 'Steve Jobs', en: 'Steve Jobs', ar: 'ستيف جوبز', ma: 'Steve Jobs' },
  },
];

export const DEFAULT_BANNER = 'sunrise';

export function getBanner(id: string | null | undefined): Banner {
  return BANNERS.find((b) => b.id === id) ?? BANNERS[0];
}
