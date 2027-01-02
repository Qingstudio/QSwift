export type AccentType = 'uk' | 'us';

export interface PhonemeGroup {
  id: string;
  title: string;
  subtitle: string;
}

export interface PhonemeItem {
  id: string;
  ukIpa: string;
  usIpa: string;
  groupId: string;
  tag: string;
  distractors: [string, string, string];
  example: {
    word: string;
    uk: string;
    us: string;
    meaning: string;
  };
}

export const PHONEME_GROUPS: PhonemeGroup[] = [
  { id: 'monophthongs', title: '单元音', subtitle: '长短元音与口型大小辨析 (12音)' },
  { id: 'diphthongs', title: '双元音', subtitle: '合口与集中双元音滑动辨析 (8音)' },
  { id: 'plosives_fricatives', title: '爆破与摩擦音', subtitle: '清浊对立与咬舌音辨析 (12音)' },
  { id: 'affricates', title: '破擦与舌音', subtitle: '卷舌与齿龈破擦音辨析 (8音)' },
  { id: 'nasals_approximants', title: '鼻音与半元音', subtitle: '前后鼻音与边音辨析 (8音)' },
];

export const PHONEMES_48: PhonemeItem[] = [
  {
    id: 'i_long', ukIpa: '/iː/', usIpa: '/iː/', groupId: 'monophthongs', tag: '长单元音',
    distractors: ['i_short', 'e', 'ei'],
    example: { word: 'see', uk: '/siː/', us: '/siː/', meaning: '看见' },
  },
  {
    id: 'i_short', ukIpa: '/ɪ/', usIpa: '/ɪ/', groupId: 'monophthongs', tag: '短单元音',
    distractors: ['i_long', 'e', 'ae'],
    example: { word: 'sit', uk: '/sɪt/', us: '/sɪt/', meaning: '坐' },
  },
  {
    id: 'e', ukIpa: '/e/', usIpa: '/ɛ/', groupId: 'monophthongs', tag: '短单元音',
    distractors: ['ae', 'i_short', 'ei'],
    example: { word: 'bed', uk: '/bed/', us: '/bɛd/', meaning: '床' },
  },
  {
    id: 'ae', ukIpa: '/æ/', usIpa: '/æ/', groupId: 'monophthongs', tag: '短单元音',
    distractors: ['e', 'uh', 'a_long'],
    example: { word: 'cat', uk: '/kæt/', us: '/kæt/', meaning: '猫' },
  },
  {
    id: 'er_long', ukIpa: '/ɜː/', usIpa: '/ɜːr/', groupId: 'monophthongs', tag: '长单元音',
    distractors: ['schwa', 'or_long', 'a_long'],
    example: { word: 'bird', uk: '/bɜːd/', us: '/bɜːrd/', meaning: '鸟' },
  },
  {
    id: 'schwa', ukIpa: '/ə/', usIpa: '/ər/', groupId: 'monophthongs', tag: '短单元音',
    distractors: ['er_long', 'uh', 'o_short'],
    example: { word: 'about', uk: '/əˈbaʊt/', us: '/əˈbaʊt/', meaning: '关于' },
  },
  {
    id: 'uh', ukIpa: '/ʌ/', usIpa: '/ʌ/', groupId: 'monophthongs', tag: '短单元音',
    distractors: ['a_long', 'ae', 'o_short'],
    example: { word: 'cup', uk: '/kʌp/', us: '/kʌp/', meaning: '杯子' },
  },
  {
    id: 'u_long', ukIpa: '/uː/', usIpa: '/uː/', groupId: 'monophthongs', tag: '长单元音',
    distractors: ['u_short', 'or_long', 'ou'],
    example: { word: 'food', uk: '/fuːd/', us: '/fuːd/', meaning: '食物' },
  },
  {
    id: 'u_short', ukIpa: '/ʊ/', usIpa: '/ʊ/', groupId: 'monophthongs', tag: '短单元音',
    distractors: ['u_long', 'o_short', 'schwa'],
    example: { word: 'book', uk: '/bʊk/', us: '/bʊk/', meaning: '书' },
  },
  {
    id: 'or_long', ukIpa: '/ɔː/', usIpa: '/ɔː/', groupId: 'monophthongs', tag: '长单元音',
    distractors: ['o_short', 'a_long', 'ou'],
    example: { word: 'door', uk: '/dɔː(r)/', us: '/dɔːr/', meaning: '门' },
  },
  {
    id: 'o_short', ukIpa: '/ɒ/', usIpa: '/ɑ/', groupId: 'monophthongs', tag: '短单元音',
    distractors: ['or_long', 'uh', 'a_long'],
    example: { word: 'hot', uk: '/hɒt/', us: '/hɑt/', meaning: '热的' },
  },
  {
    id: 'a_long', ukIpa: '/ɑː/', usIpa: '/ɑː/', groupId: 'monophthongs', tag: '长单元音',
    distractors: ['uh', 'ae', 'or_long'],
    example: { word: 'car', uk: '/kɑː(r)/', us: '/kɑːr/', meaning: '汽车' },
  },
  {
    id: 'ei', ukIpa: '/eɪ/', usIpa: '/eɪ/', groupId: 'diphthongs', tag: '合口双元音',
    distractors: ['ai', 'e', 'i_long'],
    example: { word: 'day', uk: '/deɪ/', us: '/deɪ/', meaning: '白天' },
  },
  {
    id: 'ai', ukIpa: '/aɪ/', usIpa: '/aɪ/', groupId: 'diphthongs', tag: '合口双元音',
    distractors: ['ei', 'oi', 'au'],
    example: { word: 'bike', uk: '/baɪk/', us: '/baɪk/', meaning: '自行车' },
  },
  {
    id: 'oi', ukIpa: '/ɔɪ/', usIpa: '/ɔɪ/', groupId: 'diphthongs', tag: '合口双元音',
    distractors: ['ai', 'or_long', 'ou'],
    example: { word: 'boy', uk: '/bɔɪ/', us: '/bɔɪ/', meaning: '男孩' },
  },
  {
    id: 'ou', ukIpa: '/əʊ/', usIpa: '/oʊ/', groupId: 'diphthongs', tag: '合口双元音',
    distractors: ['au', 'or_long', 'u_long'],
    example: { word: 'go', uk: '/ɡəʊ/', us: '/ɡoʊ/', meaning: '去' },
  },
  {
    id: 'au', ukIpa: '/aʊ/', usIpa: '/aʊ/', groupId: 'diphthongs', tag: '合口双元音',
    distractors: ['ou', 'ai', 'a_long'],
    example: { word: 'now', uk: '/naʊ/', us: '/naʊ/', meaning: '现在' },
  },
  {
    id: 'ear', ukIpa: '/ɪə/', usIpa: '/ɪr/', groupId: 'diphthongs', tag: '集中双元音',
    distractors: ['air', 'i_long', 'er_long'],
    example: { word: 'near', uk: '/nɪə(r)/', us: '/nɪr/', meaning: '靠近' },
  },
  {
    id: 'air', ukIpa: '/eə/', usIpa: '/er/', groupId: 'diphthongs', tag: '集中双元音',
    distractors: ['ear', 'ae', 'er_long'],
    example: { word: 'hair', uk: '/heə(r)/', us: '/her/', meaning: '头发' },
  },
  {
    id: 'ure', ukIpa: '/ʊə/', usIpa: '/ʊr/', groupId: 'diphthongs', tag: '集中双元音',
    distractors: ['ear', 'or_long', 'u_short'],
    example: { word: 'tour', uk: '/tʊə(r)/', us: '/tʊr/', meaning: '旅行' },
  },
  {
    id: 'p', ukIpa: '/p/', usIpa: '/p/', groupId: 'plosives_fricatives', tag: '清辅音 · 爆破音',
    distractors: ['b', 't', 'f'],
    example: { word: 'pen', uk: '/pen/', us: '/pɛn/', meaning: '钢笔' },
  },
  {
    id: 'b', ukIpa: '/b/', usIpa: '/b/', groupId: 'plosives_fricatives', tag: '浊辅音 · 爆破音',
    distractors: ['p', 'd', 'v'],
    example: { word: 'bag', uk: '/bæɡ/', us: '/bæɡ/', meaning: '包' },
  },
  {
    id: 't', ukIpa: '/t/', usIpa: '/t/', groupId: 'plosives_fricatives', tag: '清辅音 · 爆破音',
    distractors: ['d', 'p', 'ts'],
    example: { word: 'tea', uk: '/tiː/', us: '/tiː/', meaning: '茶' },
  },
  {
    id: 'd', ukIpa: '/d/', usIpa: '/d/', groupId: 'plosives_fricatives', tag: '浊辅音 · 爆破音',
    distractors: ['t', 'b', 'dz'],
    example: { word: 'dog', uk: '/dɒɡ/', us: '/dɔːɡ/', meaning: '狗' },
  },
  {
    id: 'k', ukIpa: '/k/', usIpa: '/k/', groupId: 'plosives_fricatives', tag: '清辅音 · 爆破音',
    distractors: ['g', 't', 'h'],
    example: { word: 'key', uk: '/kiː/', us: '/kiː/', meaning: '钥匙' },
  },
  {
    id: 'g', ukIpa: '/ɡ/', usIpa: '/ɡ/', groupId: 'plosives_fricatives', tag: '浊辅音 · 爆破音',
    distractors: ['k', 'd', 'dzh'],
    example: { word: 'get', uk: '/ɡet/', us: '/ɡɛt/', meaning: '得到' },
  },
  {
    id: 'f', ukIpa: '/f/', usIpa: '/f/', groupId: 'plosives_fricatives', tag: '清辅音 · 摩擦音',
    distractors: ['v', 'theta', 'p'],
    example: { word: 'fish', uk: '/fɪʃ/', us: '/fɪʃ/', meaning: '鱼' },
  },
  {
    id: 'v', ukIpa: '/v/', usIpa: '/v/', groupId: 'plosives_fricatives', tag: '浊辅音 · 摩擦音',
    distractors: ['f', 'eth', 'w'],
    example: { word: 'very', uk: '/ˈveri/', us: '/ˈvɛri/', meaning: '非常' },
  },
  {
    id: 'theta', ukIpa: '/θ/', usIpa: '/θ/', groupId: 'plosives_fricatives', tag: '清辅音 · 咬舌摩擦',
    distractors: ['eth', 's', 'f'],
    example: { word: 'think', uk: '/θɪŋk/', us: '/θɪŋk/', meaning: '思考' },
  },
  {
    id: 'eth', ukIpa: '/ð/', usIpa: '/ð/', groupId: 'plosives_fricatives', tag: '浊辅音 · 咬舌摩擦',
    distractors: ['theta', 'z', 'd'],
    example: { word: 'this', uk: '/ðɪs/', us: '/ðɪs/', meaning: '这个' },
  },
  {
    id: 's', ukIpa: '/s/', usIpa: '/s/', groupId: 'plosives_fricatives', tag: '清辅音 · 摩擦音',
    distractors: ['z', 'theta', 'sh'],
    example: { word: 'sun', uk: '/sʌn/', us: '/sʌn/', meaning: '太阳' },
  },
  {
    id: 'z', ukIpa: '/z/', usIpa: '/z/', groupId: 'plosives_fricatives', tag: '浊辅音 · 摩擦音',
    distractors: ['s', 'eth', 'zh'],
    example: { word: 'zoo', uk: '/zuː/', us: '/zuː/', meaning: '动物园' },
  },
  {
    id: 'sh', ukIpa: '/ʃ/', usIpa: '/ʃ/', groupId: 'affricates', tag: '清辅音 · 卷舌摩擦',
    distractors: ['zh', 'ch', 's'],
    example: { word: 'ship', uk: '/ʃɪp/', us: '/ʃɪp/', meaning: '船' },
  },
  {
    id: 'zh', ukIpa: '/ʒ/', usIpa: '/ʒ/', groupId: 'affricates', tag: '浊辅音 · 卷舌摩擦',
    distractors: ['sh', 'dzh', 'z'],
    example: { word: 'measure', uk: '/ˈmeʒə(r)/', us: '/ˈmɛʒər/', meaning: '测量' },
  },
  {
    id: 'ch', ukIpa: '/tʃ/', usIpa: '/tʃ/', groupId: 'affricates', tag: '清辅音 · 破擦音',
    distractors: ['dzh', 'sh', 'tr'],
    example: { word: 'chair', uk: '/tʃeə(r)/', us: '/tʃer/', meaning: '椅子' },
  },
  {
    id: 'dzh', ukIpa: '/dʒ/', usIpa: '/dʒ/', groupId: 'affricates', tag: '浊辅音 · 破擦音',
    distractors: ['ch', 'zh', 'dr'],
    example: { word: 'job', uk: '/dʒɒb/', us: '/dʒɑːb/', meaning: '工作' },
  },
  {
    id: 'tr', ukIpa: '/tr/', usIpa: '/tr/', groupId: 'affricates', tag: '清辅音 · 破擦音',
    distractors: ['dr', 'ch', 't'],
    example: { word: 'tree', uk: '/triː/', us: '/triː/', meaning: '树' },
  },
  {
    id: 'dr', ukIpa: '/dr/', usIpa: '/dr/', groupId: 'affricates', tag: '浊辅音 · 破擦音',
    distractors: ['tr', 'dzh', 'd'],
    example: { word: 'drink', uk: '/drɪŋk/', us: '/drɪŋk/', meaning: '喝' },
  },
  {
    id: 'ts', ukIpa: '/ts/', usIpa: '/ts/', groupId: 'affricates', tag: '清辅音 · 破擦音',
    distractors: ['dz', 's', 't'],
    example: { word: 'cats', uk: '/kæts/', us: '/kæts/', meaning: '猫(复数)' },
  },
  {
    id: 'dz', ukIpa: '/dz/', usIpa: '/dz/', groupId: 'affricates', tag: '浊辅音 · 破擦音',
    distractors: ['ts', 'z', 'd'],
    example: { word: 'beds', uk: '/bedz/', us: '/bɛdz/', meaning: '床(复数)' },
  },
  {
    id: 'm', ukIpa: '/m/', usIpa: '/m/', groupId: 'nasals_approximants', tag: '浊辅音 · 双唇鼻音',
    distractors: ['n', 'ng', 'b'],
    example: { word: 'map', uk: '/mæp/', us: '/mæp/', meaning: '地图' },
  },
  {
    id: 'n', ukIpa: '/n/', usIpa: '/n/', groupId: 'nasals_approximants', tag: '浊辅音 · 前鼻音',
    distractors: ['ng', 'm', 'l'],
    example: { word: 'no', uk: '/nəʊ/', us: '/noʊ/', meaning: '不' },
  },
  {
    id: 'ng', ukIpa: '/ŋ/', usIpa: '/ŋ/', groupId: 'nasals_approximants', tag: '浊辅音 · 后鼻音',
    distractors: ['n', 'm', 'g'],
    example: { word: 'sing', uk: '/sɪŋ/', us: '/sɪŋ/', meaning: '唱歌' },
  },
  {
    id: 'l', ukIpa: '/l/', usIpa: '/l/', groupId: 'nasals_approximants', tag: '浊辅音 · 舌侧音',
    distractors: ['r', 'n', 'w'],
    example: { word: 'look', uk: '/lʊk/', us: '/lʊk/', meaning: '看' },
  },
  {
    id: 'r', ukIpa: '/r/', usIpa: '/r/', groupId: 'nasals_approximants', tag: '浊辅音 · 卷舌音',
    distractors: ['l', 'w', 'dr'],
    example: { word: 'red', uk: '/red/', us: '/rɛd/', meaning: '红色' },
  },
  {
    id: 'h', ukIpa: '/h/', usIpa: '/h/', groupId: 'nasals_approximants', tag: '清辅音 · 声门摩擦',
    distractors: ['k', 'f', 'w'],
    example: { word: 'hat', uk: '/hæt/', us: '/hæt/', meaning: '帽子' },
  },
  {
    id: 'j', ukIpa: '/j/', usIpa: '/j/', groupId: 'nasals_approximants', tag: '浊辅音 · 半元音',
    distractors: ['i_short', 'dzh', 'w'],
    example: { word: 'yes', uk: '/jes/', us: '/jɛs/', meaning: '是的' },
  },
  {
    id: 'w', ukIpa: '/w/', usIpa: '/w/', groupId: 'nasals_approximants', tag: '浊辅音 · 半元音',
    distractors: ['v', 'u_short', 'r'],
    example: { word: 'we', uk: '/wiː/', us: '/wiː/', meaning: '我们' },
  },
];

export function ipaFor(item: PhonemeItem, accent: AccentType): string {
  return accent === 'uk' ? item.ukIpa : item.usIpa;
}

export function phonemesInGroup(groupId: string): PhonemeItem[] {
  return PHONEMES_48.filter((p) => p.groupId === groupId);
}

export type PhoneticsChartFilterId =
  | "monophthongs"
  | "diphthongs"
  | "plosives_fricatives"
  | "affricates_nasals";

export type PhoneticsChartCategoryKey = "all" | PhoneticsChartFilterId;

export const PHONETICS_CHART_FILTERS: {
  id: PhoneticsChartFilterId;
  label: string;
  groupIds: string[];
}[] = [
  { id: "monophthongs", label: "单元音", groupIds: ["monophthongs"] },
  { id: "diphthongs", label: "双元音", groupIds: ["diphthongs"] },
  {
    id: "plosives_fricatives",
    label: "爆破与摩擦音",
    groupIds: ["plosives_fricatives"],
  },
  {
    id: "affricates_nasals",
    label: "破擦与鼻音/边音",
    groupIds: ["affricates", "nasals_approximants"],
  },
];

export function chartFilterForGroupId(
  groupId: string
): PhoneticsChartFilterId | null {
  for (const f of PHONETICS_CHART_FILTERS) {
    if (f.groupIds.includes(groupId)) return f.id;
  }
  return null;
}

export function phonemesInChartFilter(
  filterId: PhoneticsChartFilterId
): PhonemeItem[] {
  const def = PHONETICS_CHART_FILTERS.find((f) => f.id === filterId);
  if (!def) return [];
  return PHONEMES_48.filter((p) => def.groupIds.includes(p.groupId));
}

export function chartFilterOptionCount(
  key: PhoneticsChartCategoryKey
): number {
  if (key === "all") return PHONEMES_48.length;
  return phonemesInChartFilter(key).length;
}
