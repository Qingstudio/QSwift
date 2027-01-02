# challenge_100 · Kokoro 双口音抽检

- 美音：`af_heart`（en-us）；英音：`bf_emma`（en-gb）。
- 规格统一：MP3 / 24kbps / 22.05kHz / 单声道；文件名 `c100_xxxx_{hash6}.mp3`，按口音分别落在 `static/audio/builtin/{us,uk}/`。
- 本次全量重跑（`--accent all --force`）覆盖 100 词 × 2 口音，并清理旧 hash 孤儿文件。

| id | word | 美式音标 | 美音文件（时长） | 英式音标 | 英音文件（时长） |
|---|---|---|---|---|---|
| c100_0001 | government | /ˈɡəvɝmənt/ | c100_0001_241a6c.mp3 (0.98s) | /ɡˈʌvənmənt/ | c100_0001_88b5ee.mp3 (0.90s) |
| c100_0007 | against | /əˈɡeɪnst/ | c100_0007_2ff4c5.mp3 (0.96s) | /ɐɡˈɛnst/ | c100_0007_98ea58.mp3 (0.75s) |
| c100_0012 | local | /ˈɫoʊkəɫ/ | c100_0012_7b9491.mp3 (0.92s) | /lˈəʊkəl/ | c100_0012_2a6797.mp3 (0.75s) |
| c100_0015 | fact | /ˈfækt/ | c100_0015_79f359.mp3 (0.79s) | /fˈækt/ | c100_0015_2c88b7.mp3 (0.60s) |
| c100_0025 | council | /ˈkaʊnsəɫ/ | c100_0025_969e72.mp3 (0.92s) | /kˈaʊnsəl/ | c100_0025_2dca35.mp3 (0.79s) |
| c100_0029 | lead | /ˈɫɛd/ | c100_0029_c66491.mp3 (0.86s) | /lˈiːd/ | c100_0029_0fd6c7.mp3 (0.66s) |
| c100_0050 | continue | /kənˈtɪnju/ | c100_0050_574c17.mp3 (0.96s) | /kəntˈɪnjuː/ | c100_0050_357b46.mp3 (0.96s) |
| c100_0054 | centre | /ˈsɛntɝ/ | c100_0054_d34435.mp3 (0.90s) | /sˈɛntɐ/ | c100_0054_0fe7b4.mp3 (0.75s) |
| c100_0060 | community | /kəmˈjunəti/ | c100_0060_0ee0a8.mp3 (1.03s) | /kəmjˈuːnɪtˌi/ | c100_0060_e11edf.mp3 (1.05s) |
| c100_0100 | experience | /ɪkˈspɪɹiəns/ | c100_0100_356dfb.mp3 (1.24s) | /ɛkspˈiəɹɪəns/ | c100_0100_1c3aee.mp3 (0.98s) |

**已知歧义**：`lead`（c100_0029）释义为「n. 领导；铅」，美/英首读分别落到 /led/ 与 /liːd/，属同形异义词源差异；如需统一某义项读音，应通过词条 enrichment 覆盖 IPA 与音频文案，不属音标源数据问题。

抽检日期：2027-01-01（双口音全量重跑）。自动校验：`npm run verify:audio`（100×2 MD5、编码、无孤儿文件）。
