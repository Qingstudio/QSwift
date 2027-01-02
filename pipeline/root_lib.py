"""Lightweight morpheme hints, normalized root families and etymology notes.

All outputs are deterministic and baked into pack JSON at build time.
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

# (rootId display, variants, core meaning, origin hint)
ROOT_TABLE: list[tuple[str, tuple[str, ...], str, str]] = [
    ("spect", ("spect", "spec", "spic"), "看", "拉丁语 specere（看）"),
    ("vis/vid", ("vis", "vid"), "看", "拉丁语 videre（看）"),
    ("aud", ("aud", "audi"), "听", "拉丁语 audire（听）"),
    ("dict", ("dict", "dic"), "说", "拉丁语 dicere（说）"),
    ("duc/duct", ("duct", "duc", "duce"), "引导", "拉丁语 ducere（引导）"),
    ("tract", ("tract",), "拉；拖", "拉丁语 trahere（拉）"),
    ("ject", ("ject",), "投掷", "拉丁语 jacere（投掷）"),
    ("mit/miss", ("miss", "mit"), "送；放开", "拉丁语 mittere（送）"),
    ("port", ("port",), "搬运", "拉丁语 portare（搬运）"),
    ("fer", ("fer",), "带来", "拉丁语 ferre（带来）"),
    ("pos/pon", ("posit", "pos", "pon"), "放置", "拉丁语 ponere（放置）"),
    ("ced/cess", ("ceed", "cess", "ced"), "走；让步", "拉丁语 cedere（走）"),
    ("tain/ten", ("tain", "tent", "ten", "tin"), "握住；保持", "拉丁语 tenere（握住）"),
    ("cap/cept", ("cept", "ceiv", "cap", "cip"), "拿；抓", "拉丁语 capere（拿）"),
    ("grad/gress", ("gress", "grad"), "走；步", "拉丁语 gradi（走）"),
    ("ped", ("ped",), "脚", "拉丁语 pes（脚）"),
    ("man/manu", ("manu", "man"), "手", "拉丁语 manus（手）"),
    ("scrib/script", ("script", "scrib"), "写", "拉丁语 scribere（写）"),
    ("graph/gram", ("graph", "gram"), "写；画", "希腊语 graphein（写）"),
    ("bio", ("bio",), "生命", "希腊语 bios（生命）"),
    ("geo", ("geo",), "地；地球", "希腊语 ge（地）"),
    ("log", ("log", "logy"), "说；学科", "希腊语 logos（言说）"),
    ("chron", ("chron",), "时间", "希腊语 chronos（时间）"),
    ("therm", ("therm",), "热", "希腊语 therme（热）"),
    ("phon", ("phon",), "声音", "希腊语 phone（声音）"),
    ("photo", ("photo",), "光", "希腊语 phos（光）"),
    ("tele", ("tele",), "远", "希腊语 tele（远）"),
    ("hydr", ("hydr",), "水", "希腊语 hydor（水）"),
    ("morph", ("morph",), "形状", "希腊语 morphe（形状）"),
    ("path", ("path",), "感觉；病", "希腊语 pathos（感受）"),
    ("psych", ("psych",), "心理；灵魂", "希腊语 psyche（灵魂）"),
    ("struct", ("struct",), "建造", "拉丁语 struere（建造）"),
    ("form", ("form",), "形状", "拉丁语 forma（形状）"),
    ("fac/fect", ("fect", "fac", "fic"), "做；制造", "拉丁语 facere（做）"),
    ("gen", ("gen",), "产生；出生", "希腊语 genos（出生）"),
    ("nat", ("nat",), "出生", "拉丁语 nasci（出生）"),
    ("fin", ("fin",), "结束；界限", "拉丁语 finis（界限）"),
    ("termin", ("termin",), "边界；结束", "拉丁语 terminus（边界）"),
    ("rupt", ("rupt",), "破；裂", "拉丁语 rumpere（破）"),
    ("fract", ("fract", "frag"), "碎；破", "拉丁语 frangere（打碎）"),
    ("press", ("press",), "压", "拉丁语 premere（压）"),
    ("vert/vers", ("vers", "vert"), "转", "拉丁语 vertere（转）"),
    ("volv", ("volut", "volv"), "卷；转", "拉丁语 volvere（卷）"),
    ("solv", ("solut", "solv"), "解开；松开", "拉丁语 solvere（解开）"),
    ("cur/cours", ("cours", "curs", "cur"), "跑；流动", "拉丁语 currere（跑）"),
    ("flu/flux", ("flu", "flux"), "流", "拉丁语 fluere（流）"),
    ("mov/mot", ("mot", "mov", "mob"), "动", "拉丁语 movere（动）"),
    ("pel/puls", ("puls", "pel"), "推；驱使", "拉丁语 pellere（推）"),
    ("spons", ("spons", "spond"), "承诺；回应", "拉丁语 spondere（承诺）"),
    ("ven/vent", ("vent", "ven"), "来", "拉丁语 venire（来）"),
    ("vict", ("vict", "vinc"), "征服", "拉丁语 vincere（征服）"),
    ("viv/vit", ("viv", "vit"), "生；活", "拉丁语 vivere（活）"),
    ("voc/vok", ("voc", "vok"), "叫；声音", "拉丁语 vocare（叫）"),
    ("cid/cis", ("cid", "cis"), "切；杀", "拉丁语 caedere（切）"),
    ("loc", ("loc",), "地方", "拉丁语 locus（地方）"),
    ("nov", ("nov",), "新", "拉丁语 novus（新）"),
    ("prim", ("prim",), "第一；最初", "拉丁语 primus（第一）"),
    ("ann/enni", ("ann", "enni"), "年", "拉丁语 annus（年）"),
    ("art", ("art",), "技艺；艺术", "拉丁语 ars（技艺）"),
    ("bell", ("bell",), "战争", "拉丁语 bellum（战争）"),
    ("brev", ("brev",), "短", "拉丁语 brevis（短）"),
    ("cand", ("cand",), "白；发光", "拉丁语 candidus（白）"),
    ("clar", ("clar",), "清楚；明亮", "拉丁语 clarus（明亮）"),
    ("corp", ("corp",), "身体", "拉丁语 corpus（身体）"),
    ("cred", ("cred",), "相信", "拉丁语 credere（相信）"),
    ("cresc", ("cresc", "cret"), "增长", "拉丁语 crescere（生长）"),
    ("domin", ("domin",), "主人；支配", "拉丁语 dominus（主人）"),
    ("don/dot", ("don", "dot"), "给予", "拉丁语 donare（给予）"),
    ("equ", ("equ",), "相等；平等", "拉丁语 aequus（平等）"),
    ("fid", ("fid",), "信任；忠诚", "拉丁语 fides（信任）"),
    ("grat", ("grat",), "感激；愉快", "拉丁语 gratus（令人愉快的）"),
    ("lingu", ("lingu",), "语言；舌头", "拉丁语 lingua（舌头）"),
    ("liter", ("liter",), "文字", "拉丁语 littera（文字）"),
    ("magn", ("magn",), "大", "拉丁语 magnus（大）"),
    ("mal", ("mal",), "坏；恶", "拉丁语 malus（坏）"),
    ("mar", ("mar",), "海", "拉丁语 mare（海）"),
    ("mater", ("mater", "matr"), "母亲", "拉丁语 mater（母亲）"),
    ("memor", ("memor",), "记忆", "拉丁语 memor（记得的）"),
    ("mens", ("mens",), "测量；尺", "拉丁语 metiri（测量）"),
    ("mill", ("mill",), "千", "拉丁语 mille（千）"),
    ("min", ("min",), "小；少", "拉丁语 minuere（减小）"),
    ("mir", ("mir",), "惊奇", "拉丁语 mirari（惊奇）"),
    ("mod", ("mod",), "方式；尺度", "拉丁语 modus（尺度）"),
    ("mor/mort", ("mort", "mor"), "死", "拉丁语 mors（死亡）"),
    ("nom/nym", ("nomin", "nom", "nym"), "名字", "拉丁语 nomen（名字）"),
    ("norm", ("norm",), "标准；规范", "拉丁语 norma（准则）"),
    ("ord", ("ordin", "ord"), "顺序；命令", "拉丁语 ordo（次序）"),
    ("part", ("part",), "部分；分开", "拉丁语 pars（部分）"),
    ("pass/pati", ("pass", "pati"), "忍受；感受", "拉丁语 pati（忍受）"),
    ("patr", ("pater", "patr"), "父亲", "拉丁语 pater（父亲）"),
    ("pend/pens", ("pend", "pens"), "悬挂；称量", "拉丁语 pendere（悬挂）"),
    ("phil", ("phil",), "爱；喜爱", "希腊语 philos（爱）"),
    ("phob", ("phob",), "怕；恐惧", "希腊语 phobos（恐惧）"),
    ("plic/plex", ("plic", "plex", "ply"), "折叠", "拉丁语 plicare（折）"),
    ("pop", ("popul", "pop"), "人民", "拉丁语 populus（人民）"),
    ("prehend", ("prehend", "prehens"), "抓住", "拉丁语 prehendere（抓）"),
    ("prob/prov", ("prob", "prov"), "试验；证明", "拉丁语 probare（检验）"),
    ("propri", ("propri",), "自己的", "拉丁语 proprius（自己的）"),
    ("punct", ("punct",), "点；刺", "拉丁语 pungere（刺）"),
    ("reg/rect", ("rect", "reg"), "直；统治", "拉丁语 regere（统治）"),
    ("rid/ris", ("rid", "ris"), "笑", "拉丁语 ridere（笑）"),
    ("rog", ("rog",), "问；要求", "拉丁语 rogare（问）"),
    ("sci", ("sci",), "知道", "拉丁语 scire（知道）"),
    ("sequ/secut", ("sequ", "secut"), "跟随", "拉丁语 sequi（跟随）"),
    ("sect", ("sect",), "切", "拉丁语 secare（切）"),
    ("sen", ("sen",), "老", "拉丁语 senex（老）"),
    ("sent/sens", ("sens", "sent"), "感觉", "拉丁语 sentire（感觉）"),
    ("serv", ("serv",), "服务；保持", "拉丁语 servus（奴仆）/ servare（保持）"),
    ("simil", ("simil", "simul"), "相似", "拉丁语 similis（相似）"),
    ("sol", ("sol",), "单独；太阳", "拉丁语 solus（单独）/ sol（太阳）"),
    ("somn", ("somn",), "睡", "拉丁语 somnus（睡眠）"),
    ("son", ("son",), "声音", "拉丁语 sonus（声音）"),
    ("soph", ("soph",), "智慧", "希腊语 sophia（智慧）"),
    ("spir", ("spir",), "呼吸", "拉丁语 spirare（呼吸）"),
    ("sta/stat", ("stat", "stit", "sta"), "站；建立", "拉丁语 stare（站立）"),
    ("strict", ("strict", "string"), "拉紧；捆", "拉丁语 stringere（拉紧）"),
    ("tact", ("tact", "tang"), "接触", "拉丁语 tangere（接触）"),
    ("techn", ("techn",), "技术；技艺", "希腊语 techne（技艺）"),
    ("tempor", ("tempor",), "时间", "拉丁语 tempus（时间）"),
    ("terr", ("terr",), "土地", "拉丁语 terra（土地）"),
    ("test", ("test",), "证明；见证", "拉丁语 testis（证人）"),
    ("text", ("text",), "编织", "拉丁语 texere（编织）"),
    ("tort", ("tort",), "扭；弯曲", "拉丁语 torquere（扭）"),
    ("trus", ("trud", "trus"), "推", "拉丁语 trudere（推）"),
    ("turb", ("turb",), "搅动；混乱", "拉丁语 turbare（搅动）"),
    ("umbr", ("umbr",), "阴影", "拉丁语 umbra（影子）"),
    ("urb", ("urb",), "城市", "拉丁语 urbs（城市）"),
    ("vad/vas", ("vad", "vas"), "走；行", "拉丁语 vadere（走）"),
    ("val", ("val", "vail"), "价值；强壮", "拉丁语 valere（强健）"),
    ("ver", ("ver",), "真实", "拉丁语 verus（真实）"),
    ("verb", ("verb",), "词；话", "拉丁语 verbum（词）"),
    ("vest", ("vest",), "衣服", "拉丁语 vestis（衣服）"),
    ("via/voy", ("via", "voy"), "路", "拉丁语 via（路）"),
    ("vor", ("vor",), "吃", "拉丁语 vorare（吞食）"),
    ("cern/cret", ("cern", "cret"), "分开；分辨", "拉丁语 cernere（分辨）"),
    ("clud/clus", ("clud", "clus"), "关闭", "拉丁语 claudere（关闭）"),
    ("flect/flex", ("flect", "flex"), "弯曲", "拉丁语 flectere（弯）"),
    ("fug", ("fug",), "逃", "拉丁语 fugere（逃）"),
    ("fund/found", ("fund", "found"), "基础；底", "拉丁语 fundus（底部）"),
    ("hab/hibit", ("habit", "hibit", "hab"), "拥有；保持", "拉丁语 habere（拥有）"),
    ("her/hes", ("her", "hes"), "粘；附", "拉丁语 haerere（粘住）"),
    ("jud/jur", ("jud", "jur"), "判断；法律", "拉丁语 judicare（判断）"),
    ("lect/leg", ("lect", "leg", "lig"), "选；读", "拉丁语 legere（选读）"),
    ("lev", ("lev",), "举起；轻", "拉丁语 levare（举起）"),
    ("liber", ("liber",), "自由", "拉丁语 liber（自由）"),
    ("lumin", ("lumin",), "光", "拉丁语 lumen（光）"),
    ("mand", ("mand",), "命令", "拉丁语 mandare（命令）"),
    ("migr", ("migr",), "迁移", "拉丁语 migrare（迁移）"),
    ("mut", ("mut",), "改变", "拉丁语 mutare（改变）"),
    ("neg", ("neg",), "否认；不", "拉丁语 negare（否认）"),
    ("numer", ("numer",), "数字", "拉丁语 numerus（数）"),
    ("oper", ("oper",), "工作", "拉丁语 opus（工作）"),
    ("opt", ("opt",), "选择", "拉丁语 optare（选择）"),
    ("pac", ("pac",), "和平", "拉丁语 pax（和平）"),
    ("par", ("par",), "准备；显现", "拉丁语 parare（准备）"),
    ("priv", ("priv",), "私有；剥夺", "拉丁语 privus（个别）"),
    ("proxim", ("proxim",), "近", "拉丁语 proximus（最近的）"),
    ("quer/quisit", ("quir", "quer", "quisit"), "寻求；问", "拉丁语 quaerere（寻求）"),
    ("radi", ("radi",), "光线；辐射", "拉丁语 radius（光线）"),
    ("sacr", ("sacr",), "神圣", "拉丁语 sacer（神圣）"),
    ("san", ("san",), "健康", "拉丁语 sanus（健康）"),
    ("soci", ("soci",), "社会；同伴", "拉丁语 socius（同伴）"),
    ("sper", ("sper",), "希望", "拉丁语 sperare（希望）"),
    ("sum/sumpt", ("sumpt", "sum"), "拿；取", "拉丁语 sumere（拿）"),
    ("tend/tens", ("tend", "tens"), "伸展；拉紧", "拉丁语 tendere（伸展）"),
    ("the/theo", ("the", "theo"), "神", "希腊语 theos（神）"),
    ("tribut", ("tribut",), "给予；分配", "拉丁语 tribuere（分配）"),
    ("vac", ("vac",), "空", "拉丁语 vacare（空）"),
    ("firm", ("firm",), "坚定；牢固", "拉丁语 firmus（坚固）"),
    ("doc", ("doc",), "教", "拉丁语 docere（教）"),
    ("apt", ("apt", "ept"), "适合；获得", "拉丁语 aptus（适合）"),
    ("dress", ("dress",), "整理；引导", "拉丁语 directus（使直）"),
    ("liber", ("liber",), "自由", "拉丁语 liber（自由）"),
]

PREFIXES: list[tuple[str, str, str]] = [
    ("counter", "counter-", "反；对应"),
    ("trans", "trans-", "穿过；转"),
    ("super", "super-", "超；在上"),
    ("under", "under-", "在下；不足"),
    ("inter", "inter-", "在…之间"),
    ("intra", "intra-", "在内"),
    ("intro", "intro-", "向内"),
    ("extra", "extra-", "超出"),
    ("circum", "circum-", "环绕"),
    ("contra", "contra-", "反对"),
    ("micro", "micro-", "微小"),
    ("macro", "macro-", "宏大"),
    ("multi", "multi-", "多"),
    ("mono", "mono-", "单一"),
    ("poly", "poly-", "多"),
    ("semi", "semi-", "半"),
    ("ultra", "ultra-", "超；极"),
    ("hyper", "hyper-", "过度；超"),
    ("fore", "fore-", "前；预先"),
    ("auto", "auto-", "自己"),
    ("anti", "anti-", "反对"),
    ("ante", "ante-", "在前"),
    ("post", "post-", "在后"),
    ("over", "over-", "过度；在上"),
    ("peri", "peri-", "周围"),
    ("mid", "mid-", "中间"),
    ("mini", "mini-", "小"),
    ("vice", "vice-", "副"),
    ("bene", "bene-", "好"),
    ("tele", "tele-", "远"),
    ("pre", "pre-", "前；预先"),
    ("pro", "pro-", "向前"),
    ("retro", "retro-", "向后"),
    ("sub", "sub-", "在…下"),
    ("suc", "suc-", "在…下"),
    ("suf", "suf-", "在…下"),
    ("sup", "sup-", "在…下"),
    ("sur", "sur-", "超；在上"),
    ("dis", "dis-", "不；分开"),
    ("dif", "dif-", "分开"),
    ("com", "com-", "共同"),
    ("con", "con-", "共同；一起"),
    ("col", "col-", "共同"),
    ("cor", "cor-", "共同；一起"),
    ("sym", "sym-", "共同"),
    ("syn", "syn-", "共同"),
    ("per", "per-", "贯穿；彻底"),
    ("epi", "epi-", "在上"),
    ("ob", "ob-", "反对；朝向"),
    ("oc", "oc-", "朝向"),
    ("op", "op-", "朝向"),
    ("ad", "ad-", "向；朝"),
    ("ac", "ac-", "向；朝"),
    ("af", "af-", "向；朝"),
    ("ag", "ag-", "向；朝"),
    ("ap", "ap-", "向；朝"),
    ("ar", "ar-", "向；朝"),
    ("as", "as-", "向；朝"),
    ("at", "at-", "向；朝"),
    ("ex", "ex-", "出；向外"),
    ("ef", "ef-", "出；向外"),
    ("en", "en-", "使；进入"),
    ("em", "em-", "使；进入"),
    ("de", "de-", "向下；离开；否定"),
    ("re", "re-", "再；回"),
    ("un", "un-", "不；相反"),
    ("non", "non-", "非；不"),
    ("mis", "mis-", "错误；坏"),
    ("out", "out-", "超出；向外"),
    ("in", "in-", "向内；不"),
    ("il", "il-", "不；在内"),
    ("im", "im-", "不；向内"),
    ("ir", "ir-", "不；向内"),
    ("bi", "bi-", "二；双"),
    ("tri", "tri-", "三"),
    ("uni", "uni-", "一；单"),
    ("e", "e-", "出；向外"),
]

SUFFIXES: list[tuple[str, str, str]] = [
    ("ability", "-ability", "…的能力"),
    ("ibility", "-ibility", "…的能力"),
    ("ation", "-ation", "名词：行为/状态"),
    ("ition", "-ition", "名词：行为/状态"),
    ("ution", "-ution", "名词：行为/结果"),
    ("sion", "-sion", "名词：行为/状态"),
    ("tion", "-tion", "名词：行为/状态"),
    ("ment", "-ment", "名词：结果/状态"),
    ("ness", "-ness", "名词：性质/状态"),
    ("ship", "-ship", "名词：身份/关系"),
    ("hood", "-hood", "名词：身份/时期"),
    ("ance", "-ance", "名词：状态/性质"),
    ("ence", "-ence", "名词：状态/性质"),
    ("ancy", "-ancy", "名词：状态/性质"),
    ("ency", "-ency", "名词：状态/性质"),
    ("ism", "-ism", "主义；学说"),
    ("ist", "-ist", "…人；…家"),
    ("ity", "-ity", "名词：性质/状态"),
    ("tude", "-tude", "名词：状态"),
    ("ure", "-ure", "名词：行为/结果"),
    ("age", "-age", "名词：行为/状态"),
    ("dom", "-dom", "名词：领域/状态"),
    ("ary", "-ary", "…的；场所"),
    ("ory", "-ory", "…的；场所"),
    ("able", "-able", "能…的"),
    ("ible", "-ible", "能…的"),
    ("ful", "-ful", "充满…的"),
    ("less", "-less", "无…的"),
    ("ous", "-ous", "充满…的"),
    ("ious", "-ious", "充满…的"),
    ("eous", "-eous", "充满…的"),
    ("ive", "-ive", "有…性质的"),
    ("ative", "-ative", "有…性质的"),
    ("ical", "-ical", "…的"),
    ("ical", "-ical", "…的"),
    ("ant", "-ant", "…的；…人"),
    ("ent", "-ent", "…的；…人"),
    ("ative", "-ative", "…的"),
    ("ize", "-ize", "使…"),
    ("ise", "-ise", "使…"),
    ("ify", "-ify", "使…"),
    ("ate", "-ate", "使…；…的"),
    ("fy", "-fy", "使…"),
    ("ic", "-ic", "…的；…学"),
    ("al", "-al", "…的；行为"),
    ("ial", "-ial", "…的"),
    ("ual", "-ual", "…的"),
    ("ar", "-ar", "…的；…人"),
    ("er", "-er", "…人/物"),
    ("or", "-or", "…人/物"),
    ("ee", "-ee", "被…的人"),
    ("ist", "-ist", "…人"),
    ("ly", "-ly", "…地；…的"),
    ("y", "-y", "…的；状态"),
    ("ing", "-ing", "进行；名词"),
    ("ed", "-ed", "已…的"),
    ("en", "-en", "使…；由…制成"),
    ("some", "-some", "引起…的"),
    ("ward", "-ward", "朝向"),
    ("fold", "-fold", "…倍"),
    ("most", "-most", "最…的"),
    ("s", "-s", "复数/第三人称"),
]

_HEX_EXCLUDE = {"able", "ation"}

SPECIAL_ETYMOLOGY_NOTES: dict[str, str] = {
    "salary": "古罗马以盐（sal）充当军饷，salary 原意是买盐钱。",
    "disaster": "dis-（坏）+ aster（星），古人认为灾祸源自星象不吉。",
    "companion": "com-（共同）+ pan（面包），同吃面包的人即伙伴。",
    "nice": "拉丁语 nescius 原意“无知”，几经演变才成了“美好”。",
    "candidate": "古罗马竞选者身穿白袍（candidus），candidate 即“穿白衣的人”。",
    "bankrupt": "banca（长凳）+ rupt（断）：银行家被砸断长凳即破产。",
    "escape": "ex-（出）+ cappa（斗篷）：抓住斗篷就能脱身。",
    "calculate": "拉丁语 calculus 指小石子，古人用小石子计数。",
    "museum": "希腊语 mouseion 是缪斯女神庙，后指收藏学识之所。",
    "sandwich": "据说三明治伯爵为不离开牌桌，让仆人把肉夹进面包。",
    "boycott": "源自19世纪抵制其收租的庄园管家 Boycott 上尉。",
    "quarantine": "源自意大利语“四十天”，入港船只需隔离四十天。",
    "alphabet": "希腊语 alpha + beta，即前两个字母。",
    "bicycle": "bi-（二）+ cycle（圆），两个轮子的车。",
    "telephone": "tele-（远）+ phon（声音），“远处传来的声音”。",
    "television": "tele-（远）+ vis（看）+ -ion：远处的画面。",
    "photograph": "photo-（光）+ graph（写），“用光写下来”。",
    "geography": "geo-（地）+ graph（写），“描写大地”。",
    "biography": "bio-（生命）+ graph（写），“写下一生”。",
    "microscope": "micro-（小）+ scop（看），“看小东西的镜子”。",
    "telescope": "tele-（远）+ scop（看），“看远处的镜子”。",
    "invisible": "in-（不）+ vis（看）+ -ible（能…的）：看不见的。",
    "export": "ex-（出）+ port（搬运）：运出去即出口。",
    "import": "im-（进）+ port（搬运）：运进来即进口。",
    "transport": "trans-（穿过）+ port（搬运）：运到另一边。",
    "portable": "port（搬运）+ -able（能…的）：能带走的。",
    "dictionary": "dict（说）+ -ion + -ary：汇集“说法”的书。",
    "predict": "pre-（预先）+ dict（说）：预先说出即预言。",
    "contradict": "contra-（反）+ dict（说）：反着说即反驳。",
    "inspect": "in-（向内）+ spect（看）：向里仔细看即检查。",
    "respect": "re-（再）+ spect（看）：值得再看一眼即尊敬。",
    "prospect": "pro-（向前）+ spect（看）：向前看即前景。",
    "suspect": "sus-（在下）+ spect（看）：在下面打量即怀疑。",
    "spectator": "spect（看）+ -ator（人）：观看的人即观众。",
    "attract": "at-（向）+ tract（拉）：把人拉过来即吸引。",
    "distract": "dis-（分开）+ tract（拉）：把注意力拉开即分心。",
    "extract": "ex-（出）+ tract（拉）：拉出来即提取。",
    "contract": "con-（共同）+ tract（拉）：拉到一起即合同/收缩。",
    "instruct": "in-（向内）+ struct（建造）：在脑中搭建即教导。",
    "construction": "con-（共同）+ struct（建造）+ -ion：一起搭建即建设。",
    "incredible": "in-（不）+ cred（相信）+ -ible（能…的）：难以置信的。",
    "credit": "cred（相信）+ -it：因相信而给予信任/信用。",
    "benefit": "bene-（好）+ fit（做）：做好事带来益处。",
    "manuscript": "manu（手）+ script（写）：手写的稿子。",
    "describe": "de-（向下）+ scrib（写）：写下来即描述。",
    "subscribe": "sub-（在下）+ scrib（写）：在下方签名即订阅。",
    "university": "uni（一）+ vers（转）+ -ity：师生同向而聚的学府。",
    "anniversary": "ann（年）+ vers（转）+ -ary：年年转回的那一天。",
    "depend": "de-（向下）+ pend（悬挂）：悬于其下即依赖。",
    "expensive": "ex-（出）+ pens（称量）+ -ive：要付出很多重量的即昂贵。",
    "export2": "",
}

_LANG_HINTS: list[tuple[str, str]] = [
    ("Ancient Greek", "古希腊语"),
    ("Greek", "希腊语"),
    ("Latin", "拉丁语"),
    ("Old French", "古法语"),
    ("French", "法语"),
    ("Old English", "古英语"),
    ("Middle English", "中古英语"),
]


def _build_variant_index() -> list[tuple[str, str, tuple[str, ...], str, str]]:
    entries: list[tuple[str, str, tuple[str, ...], str, str]] = []
    for root_id, variants, meaning, origin in ROOT_TABLE:
        entries.append((root_id, variants[0], variants, meaning, origin))
    return entries


_ROOT_ENTRIES = _build_variant_index()
# variant -> (rootId, meaning, origin), longest variant matches first
_VARIANT_MAP: dict[str, tuple[str, str, str]] = {}
for _root_id, _disp, _variants, _meaning, _origin in _ROOT_ENTRIES:
    for _v in _variants:
        _VARIANT_MAP.setdefault(_v, (_root_id, _meaning, _origin))
_VARIANTS_BY_LEN = sorted(_VARIANT_MAP.keys(), key=len, reverse=True)

_PREFIX_BY_LEN = sorted(PREFIXES, key=lambda p: len(p[0]), reverse=True)
_SUFFIX_BY_LEN = sorted(
    [(v, label, meaning) for v, label, meaning in SUFFIXES], key=lambda s: len(s[0]), reverse=True
)


def _match_prefixes(word: str, max_depth: int = 2) -> list[list[tuple[str, str, str]]]:
    """Return possible prefix chains (each item: (form, label, meaning))."""
    results: list[list[tuple[str, str, str]]] = []

    def dfs(rest: str, chain: list[tuple[str, str, str]]) -> None:
        results.append(list(chain))
        if len(chain) >= max_depth:
            return
        for form, label, meaning in _PREFIX_BY_LEN:
            if len(rest) - len(form) < 3:
                continue
            if rest.startswith(form):
                dfs(rest[len(form) :], chain + [(form, label, meaning)])

    dfs(word, [])
    return results


def _decompose_suffixes(tail: str, depth: int = 0) -> list[tuple[str, str, str]] | None:
    if tail == "":
        return []
    if depth >= 3:
        return None
    for form, label, meaning in _SUFFIX_BY_LEN:
        if tail == form:
            return [(form, label, meaning)]
        if tail.endswith(form) and len(tail) - len(form) >= 3:
            prev = _decompose_suffixes(tail[: -len(form)], depth + 1)
            if prev is not None:
                return prev + [(form, label, meaning)]
    return None


# Words whose surface form resembles a root+affix pattern but whose real etymology differs.
# They are excluded from automatic decomposition to avoid 牵强附会.
AUTO_DECOMPOSE_BLOCKLIST = {
    "evening",
    "miner",
    "injury",
    "examination",
    "present",
    "presentation",
    "represent",
    "representative",
    "presence",
}


def decompose_word(word: str) -> dict | None:
    """Strict decomposition: prefix chain + known root + suffix chain must consume all letters."""
    w = word.lower()
    if w in AUTO_DECOMPOSE_BLOCKLIST:
        return None
    best: dict | None = None
    for chain in _match_prefixes(w):
        if any(len(p[0]) == 1 for p in chain) and len(chain) > 1:
            continue
        if any(p[0] == "e" for p in chain) and w.endswith("ing"):
            continue
        rest = w[sum(len(p[0]) for p in chain) :]
        if len(rest) < 3:
            continue
        for variant in _VARIANTS_BY_LEN:
            if not rest.startswith(variant):
                continue
            tail = rest[len(variant) :]
            # prefer longest root first, so break after first successful match for this chain
            suffixes = _decompose_suffixes(tail)
            if suffixes is None:
                continue
            root_id, meaning, origin = _VARIANT_MAP[variant]
            cand = {
                "prefixes": chain,
                "rootVariant": variant,
                "rootId": root_id,
                "rootMeaning": meaning,
                "origin": origin,
                "suffixes": suffixes,
            }
            # scoring: prefer more affix segments, then longer root variant
            score = (len(chain) + len(suffixes), len(variant))
            if best is None or score > best["_score"]:
                cand["_score"] = score
                best = cand
            break
    return best


def _load_json(path: Path) -> dict:
    if not path.is_file():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def load_morpheme_overrides(path: Path) -> dict[str, dict]:
    data = _load_json(path)
    return {k.strip().lower(): v for k, v in data.items() if isinstance(v, dict)}


def load_etymology_notes(path: Path) -> dict[str, str]:
    data = _load_json(path)
    notes = {k.strip().lower(): str(v).strip() for k, v in data.items() if str(v).strip()}
    # built-in classics ship as defaults; JSON can extend/override
    merged = dict(SPECIAL_ETYMOLOGY_NOTES)
    merged.pop("export2", None)
    merged.update(notes)
    return {k: v[:50] for k, v in merged.items() if v}


def load_kaikki_etymology(path: Path) -> dict[str, dict]:
    """Aggregate filtered kaikki records per word (memory-light: only target records)."""
    out: dict[str, dict] = {}
    if not path.is_file():
        return out
    with path.open(encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except json.JSONDecodeError:
                continue
            w = str(rec.get("word") or "").lower()
            if not w:
                continue
            slot = out.setdefault(
                w, {"etymology_text": "", "glosses": [], "derived": [], "related": []}
            )
            if rec.get("etymology_text") and len(rec["etymology_text"]) > len(slot["etymology_text"]):
                slot["etymology_text"] = rec["etymology_text"]
            for key in ("glosses", "derived", "related"):
                for v in rec.get(key) or []:
                    if v and v not in slot[key] and len(slot[key]) < 30:
                        slot[key].append(v)
    return out


def detect_origin_language(etymology_text: str) -> str:
    if not etymology_text:
        return ""
    # inspect only the leading part to pick the earliest ancestor language mentioned
    head = etymology_text[:140]
    best: tuple[int, str] | None = None
    for needle, label in _LANG_HINTS:
        idx = head.find(needle)
        if idx >= 0 and (best is None or idx < best[0]):
            best = (idx, label)
    return best[1] if best else ""


def format_hint(dec: dict, glosses: list[str]) -> str:
    parts: list[str] = []
    for _form, label, meaning in dec["prefixes"]:
        parts.append(f"{label}（{meaning}）")
    parts.append(f"{dec['rootVariant']}（{dec['rootMeaning']}）")
    for _form, label, meaning in dec["suffixes"]:
        parts.append(f"{label}（{meaning}）")
    if len(parts) < 2:
        return ""
    tail = "；".join(glosses[:2]) if glosses else ""
    hint = "+ ".join(parts)
    if tail:
        hint += f"→ {tail}"
    return hint


def build_morpheme_data(
    *,
    words: list[str],
    gloss_map: dict[str, list[str]],
    overrides: dict[str, dict],
    etymology_notes: dict[str, str],
    kaikki: dict[str, dict],
) -> tuple[dict[str, dict], dict[str, dict]]:
    """Return (per-word morpheme info, root index with >=2 members)."""
    per_word: dict[str, dict] = {}
    members_by_root: dict[str, list[str]] = defaultdict(list)

    for w in words:
        ov = overrides.get(w) or {}
        hint = str(ov.get("hint") or "").strip()
        root_id = str(ov.get("rootId") or "").strip()
        root_meaning = str(ov.get("rootMeaning") or "").strip()
        origin = str(ov.get("origin") or "").strip()
        if not root_id and not ov.get("disableAuto"):
            dec = decompose_word(w)
            if dec:
                root_id = dec["rootId"]
                root_meaning = dec["rootMeaning"]
                origin = dec["origin"]
                if not hint:
                    hint = format_hint(dec, gloss_map.get(w) or [])
        gen_note = ""
        if root_id:
            members_by_root[root_id].append(w)
            if not root_meaning or not origin:
                for v in ROOT_TABLE:
                    if v[0] == root_id:
                        root_meaning = root_meaning or v[2]
                        origin = origin or v[3]
                        break
            if not gen_note and origin:
                kaikki_reco = kaikki.get(w) or {}
                lang = detect_origin_language(str(kaikki_reco.get("etymology_text") or ""))
                if lang:
                    gen_note = f"源自{lang}，词根 {root_id} 意为“{root_meaning}”。"
                else:
                    gen_note = f"词根 {root_id} 源自{origin}，与同根词串记更牢。"
        note = ""
        kaikki_rec = kaikki.get(w) or {}
        if etymology_notes.get(w):
            note = etymology_notes[w]
        elif w in SPECIAL_ETYMOLOGY_NOTES:
            note = SPECIAL_ETYMOLOGY_NOTES[w]
        per_word[w] = {
            "morphemeHint": hint[:60],
            "rootId": root_id or None,
            "rootMeaning": root_meaning or None,
            "_genNote": gen_note,
            "_kaikkiEtymology": bool(kaikki_rec.get("etymology_text")),
        }

    roots: dict[str, dict] = {}
    for root_id, members in sorted(members_by_root.items()):
        if len(members) < 2:
            continue
        meaning = ""
        for v in ROOT_TABLE:
            if v[0] == root_id:
                meaning = v[2]
                break
        roots[root_id] = {
            "root": root_id,
            "meaning": meaning,
            "words": sorted(members),
        }

    # Auto etymology note: one representative (shortest) per root family + curated notes.
    for root_id, entry in roots.items():
        rep = sorted(entry["words"], key=lambda x: (len(x), x))[0]
        gen = per_word[rep].get("_genNote") or ""
        if gen and not etymology_notes.get(rep):
            per_word[rep]["etymologyNote"] = gen[:50]
    for w, info in per_word.items():
        if etymology_notes.get(w):
            info["etymologyNote"] = etymology_notes[w][:50]
        elif w in SPECIAL_ETYMOLOGY_NOTES:
            info["etymologyNote"] = SPECIAL_ETYMOLOGY_NOTES[w][:50]
        else:
            info.setdefault("etymologyNote", "")
        info.pop("_genNote", None)
        info.pop("_kaikkiEtymology", None)
        # rootId kept only when root exists in the family index
        if info["rootId"] and info["rootId"] not in roots:
            # single-member roots still keep rootId for morpheme hint usage, but UI capsule requires roots lookup
            pass
    return per_word, roots
