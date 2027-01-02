/** 词汇所属三词池编号：1=已掌握保级池 | 2=待加强巩固池(1/2) | 3=陌生攻坚池(0/2) */
export type PoolId = 1 | 2 | 3;

/** 精简考点释义（卡片正面提示 / 选择题测试） */
export interface ExamMeaning {
  pos: string;
  glosses: string[];
  /** 展示文本，如 "v. 解决；演讲" */
  text: string;
  /** 熟词僻义：考试常考但不常见的义项 */
  rareSense?: string;
  /** 是否为典型熟词僻义词条 */
  isRareSense?: boolean;
  /** 常见义（对照提示） */
  commonMeaning?: string | null;
}

/** 按词性分组的完整释义 */
export interface PosMeaningGroup {
  pos: string;
  glosses: string[];
}

/** 反馈卡例句（仅作答后第二拍展示） */
export interface WordExample {
  en: string;
  zh: string;
}

/** 词根同源索引条目（仅索引 >= 2 个同根词的词根） */
export interface RootEntry {
  root: string;
  meaning: string;
  /** 当前词包内同源词的 wordId（= lemma）列表，按词包顺序 */
  words: string[];
}

export type RootIndex = Record<string, RootEntry>;

/** 词书包元信息 */
export interface DeckMeta {
  id: string;
  name: string;
  totalCount: number;
  isBuiltinOffline: boolean;
  /** 词库分层：cet4_core / cet4_full / cet6_inc / cet6_full / kaoyan_full */
  tier?: string;
  description?: string;
  /** 词包内同根词族数量 */
  rootCount?: number;
}

/** 词条静态词库数据 */
export interface WordItem {
  id: string;
  /** 规范化词目（跨词包全局进度索引键） */
  lemma?: string;
  deckId: string;
  word: string;
  syllables: string[];
  stressIndex: number;
  ipa: string;
  /** 美式音标（切换美音时展示） */
  ipaUs?: string;
  /** 英式音标（切换英音时展示） */
  ipaUk?: string;
  meaning: string;
  /** 精简考点释义（含熟词僻义标记） */
  examMeaning?: ExamMeaning;
  /** 完整分词性释义 */
  fullMeanings?: PosMeaningGroup[];
  distractors: [string, string, string];
  mnemonic: string;
  /** 一行构词拆解（无明显构词结构时为空字符串） */
  morphemeHint?: string;
  /** 归一化标准词根 ID，如 spect / duc/duct / tract */
  rootId?: string;
  /** 折叠式词源典故（<=50 字，可为空） */
  etymologyNote?: string;
  /** 熟词僻义补充列表，如 ["v. 挪用", "adj. 恰当的"]；反馈卡展示 */
  rareMeanings?: string[];
  /** 英文短例句 + 浅色中文译文；反馈卡展示，作答前不渲染 */
  example?: WordExample;
  thresholdMs: number;
  /** 旧版美音 CDN 地址（兼容字段，等价于 audioUrlUs） */
  audioUrl?: string;
  /** 旧版美音内置文件名（兼容字段，等价于 audioFileUs） */
  audioFile?: string;
  /** 旧版美音音频哈希（兼容字段，等价于 audioHashUs） */
  audioHash?: string;
  /** 美音内置/离线 mp3 文件名 */
  audioFileUs?: string;
  /** 美音音频内容 MD5 前 6 位 */
  audioHashUs?: string;
  /** 美音 CDN 远程地址 */
  audioUrlUs?: string;
  /** 英音内置/离线 mp3 文件名（与美音同命名规则） */
  audioFileUk?: string;
  /** 英音音频内容 MD5 前 6 位 */
  audioHashUk?: string;
  /** 英音 CDN 远程地址 */
  audioUrlUk?: string;
  /** 原生慢速轨（Kokoro 慢速重合成）美音内置/离线 mp3 文件名 */
  audioFileUsSlow?: string;
  /** 原生慢速轨英音内置/离线 mp3 文件名 */
  audioFileUkSlow?: string;
  /** 慢速轨美音 CDN 远程地址 */
  audioUrlUsSlow?: string;
  /** 慢速轨英音 CDN 远程地址 */
  audioUrlUkSlow?: string;
}

/** 词包 JSON 结构（words 为词条数组，roots 为顶层词根索引） */
export interface VocabPack {
  meta: DeckMeta;
  roots?: RootIndex;
  words: WordItem[];
}

/** 单词动态学习进度 */
export interface WordProgress {
  wordId: string;
  pool: PoolId;
  validHits: 0 | 1 | 2;
  lastValidHitAt: number;
  /** 最近一次实际练到该词的时间（含慢答/复测）；旧备份无此字段时回退 lastValidHitAt */
  lastPracticedAt?: number;
  isStarred: boolean;
  isMasteredManual: boolean;
  reviewCount: number;
  updatedAt: number;
  deviceId: string;
  /** 长期复习试验：阶段 1–4，默认无（按需渐进加入） */
  longReviewStage?: 1 | 2 | 3 | 4 | 5 | 6;
  /** 长期复习下次到期时间戳（本地日界） */
  longReviewDueAt?: number;
  /** 慢答对累计：2 次慢答对等效 1 次有效命中（仅作用于 0/2 → 1/2） */
  softCorrectCount?: number;
  /** Pool 2 阶梯冷却档位 0–4（见 scheduler/ladder） */
  step?: number;
  /** 连续 FAST_HIT 计数，用于毕业判定 */
  fastStreak?: number;
  /** 答错回落累计（调度紧急度权重） */
  lapses?: number;
}

/** 单次 4 选 1 作答判定结果 */
export interface QuizAnswerResult {
  wordId: string;
  isCorrect: boolean;
  isFastValid: boolean;
  isCooldownBlocked: boolean;
  promotedToPool1: boolean;
  /** 常规 4 选 1 已达 2/2 条件，待拼写门禁确认后才正式掌握 */
  justGraduated: boolean;
  newValidHits: 0 | 1 | 2;
  newPool: PoolId;
  requeueInSession: boolean;
  /** 慢答对软增量生效（0/2 → 1/2） */
  softBumpedToPool2: boolean;
}

export interface StorageRoot {
  schemaVersion: 1;
  progressUpdatedAt: number;
  settingsUpdatedAt: number;
  deviceId: string;
  progress: WordProgress[];
  settings: {
    deckId: string;
    groupSize: number; // 每组词量，5 ~ 100 的整数
    pauseMs: 500 | 1000 | 1500 | 2000 | 2200 | 3000;
    playRepeat: 1 | 2 | 3;
    showIpa: boolean;
    showMeaning: boolean;
    phoneticsPassed: boolean;
    /** 用户自述已学过音标（不视为正式检验通过） */
    phoneticsStudiedAck?: boolean;
    /** 默认关闭的长期复习试验 */
    longReviewExperiment?: boolean;
    blindListen?: boolean;
    /** 验收四选一前是否先遮罩，让用户主动回忆释义后再点开选项；默认关（直接显示选项） */
    recallBeforeOptions?: boolean;
    /** 全局音标体系：音标课堂、通关检验、背单词共用；默认美式 */
    phoneticSystem: "us" | "uk";
    /** 考前混合口音：开启后每张背词卡片随机美/英口音并同步音标；默认关 */
    randomAccent: boolean;
    /** 音源模式：unified=极简统一音色（全量 Kokoro，默认）；human_first=真人原声优先（缺失回退 Kokoro） */
    audioMode?: "unified" | "human_first";
    /** 单词朗读语速档位：0.75 / 0.85 / 0.95 / 1.0；默认 0.85 */
    speechRate?: 0.75 | 0.85 | 0.95 | 1.0;
    /** 双读：一次发音 = 常速 + 留白 + 慢速复听；默认开 */
    doubleRead?: boolean;
    /** 双读中间留给用户跟读的留白（毫秒）：600 / 900 / 1200；默认 900 */
    readGapMs?: 600 | 900 | 1200;
    /** 离线语音包 / 清单的镜像基地址（GitHub Releases 下载前缀、R2 自定义域等）；留空=不启用离线包远程拉取 */
    audioBaseUrl?: string;
    /** 答对后自动下一词：0=关闭；默认 1500ms */
    autoNextOnCorrectMs?: 0 | 1000 | 1500 | 2000 | 3000;
    /** 四选一选项布局：list=纵向四行(1×4)，grid=四宫格(2×2)；默认 list */
    quizOptionLayout?: "list" | "grid";
    /** 音标通关：答对自动下一音标；-1=读完例词后 */
    phoneticsAutoNextOnCorrectMs?: 0 | 1000 | 1500 | 2000 | 3000 | -1;
    /** 音标通关：答对后自动朗读三个例词；默认开 */
    phoneticsAutoReadExamplesOnCorrect?: boolean;
    /** 音标通关：答错后自动重播题干音；默认关 */
    phoneticsAutoReplayPromptOnWrong?: boolean;
  };
}

export type ScheduleMode = "all" | "pool1" | "pool2" | "pool3";

export interface ScheduleResult {
  wordIds: string[];
  readyCounts: {
    pool1: number;
    pool2: number;
    pool3: number;
    pool2Cooldown: number;
  };
  warning?: string;
  /** pool2 专项：本组中含冷却词仅练习不计次 */
  practiceOnlyCooldown?: boolean;
}

export interface ProgressSnapshot {
  wordId: string;
  pool: PoolId;
  validHits: 0 | 1 | 2;
  lastValidHitAt: number;
  lastPracticedAt?: number;
  isMasteredManual: boolean;
  longReviewStage?: 1 | 2 | 3 | 4 | 5 | 6;
  longReviewDueAt?: number;
}

export interface ListSwipeUndoPayload {
  wordId: string;
  index: number;
  progressBefore: ProgressSnapshot;
  replenishedWordId: string | null;
  /** 左滑前是否已存在进度记录；false 表示该词是本次左滑新建，撤回时直接删除以保持稀疏存储 */
  existedBefore: boolean;
}