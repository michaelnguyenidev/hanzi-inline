import { describe, expect, it } from 'vitest';
import polyphones from '../fixtures/polyphones.json';
import { hanVietOf, lookup, toNumberedPinyin, toSimplified } from '../../core/reading';

type Sample = [string, [string, string][]];
const sentences = (polyphones as Sample[]).map(([s]) => s);

describe('toNumberedPinyin', () => {
  it.each([
    ['zhǎng', 'zhang3'], ['cháng', 'chang2'], ['yī', 'yi1'], ['hào', 'hao4'], ['zhe', 'zhe5'],
    ['lǜ', 'lu:4'], ['nǚ', 'nu:3'], ['lüè', 'lu:e4'], ['ê̄', 'e1'],
  ])('%s -> %s', (py, key) => {
    expect(toNumberedPinyin(py)).toBe(key);
  });
});

describe('hanViet by character and pinyin (H1, H2)', () => {
  // the 26 pairs from the issue, checked by hand: [character, pinyin, first Hán Việt reading]
  const pairs: [string, string, string][] = [
    ['長', 'zhǎng', 'trưởng'], ['長', 'cháng', 'trường'], ['樂', 'yuè', 'nhạc'], ['樂', 'lè', 'lạc'],
    ['重', 'chóng', 'trùng'], ['重', 'zhòng', 'trọng'], ['行', 'háng', 'hàng'], ['行', 'xíng', 'hành'],
    ['好', 'hǎo', 'hảo'], ['好', 'hào', 'hiếu'], ['調', 'diào', 'điệu'], ['調', 'tiáo', 'điều'],
    ['會', 'kuài', 'cối'], ['會', 'huì', 'hội'], ['教', 'jiāo', 'giao'], ['教', 'jiào', 'giáo'],
    ['為', 'wèi', 'vị'], ['為', 'wéi', 'vi'], ['藏', 'cáng', 'tàng'], ['藏', 'zàng', 'tạng'],
    ['銀', 'yín', 'ngân'], ['我', 'wǒ', 'ngã'], ['著', 'zhù', 'trứ'], ['還', 'huán', 'hoàn'],
    ['都', 'dū', 'đô'], ['空', 'kōng', 'không'],
  ];

  it.each(pairs)('%s %s -> %s', (ch, py, hv) => {
    expect(hanVietOf(ch, py)[0]).toBe(hv);
  });

  it.each([
    ['不是', 'bú', 'ㄅㄨˊ'], ['不要', 'bú', 'ㄅㄨˊ'], ['不對', 'bú', 'ㄅㄨˊ'], ['不会', 'bú', 'ㄅㄨˊ'],
    ['好不好', 'bu', '˙ㄅㄨ'],
  ])('不 keeps bất when its tone changes: %s (#17)', (text, py, zhuyin) => {
    const bu = lookup(text).find((c) => c.char === '不')!;
    expect([bu.pinyin, bu.zhuyin, bu.hanViet]).toEqual([py, zhuyin, ['bất']]);
  });

  it('gives 不 no reading for a pinyin that is not a tone change of bù', () => {
    expect(hanVietOf('不', 'fǒu')).toEqual([]);
  });

  // [text, pinyin, zhuyin, Hán Việt] of the hair character 髮 / 发 (#18)
  it.each([
    ['頭髮', 'fa', 'ㄈㄚˇ', 'phát'], // neutral tone: pinyin and zhuyin as before, only the Hán Việt was missing
    ['头发', 'fa', '˙ㄈㄚ', 'phát'],
    ['理髮', 'fà', 'ㄈㄚˇ', 'phát'],
    ['理发', 'fà', 'ㄈㄚˋ', 'phát'],
    ['洗髮', 'fà', 'ㄈㄚˇ', 'phát'],
    ['洗发', 'fà', 'ㄈㄚˋ', 'phát'],
    ['髮', 'fà', 'ㄈㄚˇ', 'phát'],
    ['金髮', 'fà', 'ㄈㄚˇ', 'phát'],
    ['白髮', 'fà', 'ㄈㄚˇ', 'phát'],
    ['發現', 'fā', 'ㄈㄚ', 'phát'], // 發 is another character
  ])('hair is read fà: %s (#18)', (text, py, zhuyin, hanViet) => {
    const fa = lookup(text).find((c) => '髮发發'.includes(c.char))!;
    expect([fa.pinyin, fa.zhuyin, fa.hanViet]).toEqual([py, zhuyin, [hanViet]]);
  });

  it.each(['他去理髮。', '我要理发。', '去理发店', '先洗发，再理发', '洗发水', '𠀀理发'])('finds hair inside a sentence: %s (#18)', (text) => {
    const all = lookup(text).filter((c) => c.char === '发' || c.char === '髮');
    expect(all.map((c) => c.pinyin)).toEqual(all.map(() => 'fà'));
  });

  it.each([
    '染发', '金发', '秀发', '护发素', '发胶', '发夹', '发丝', '黑发', '理个发', '理了发', '洗了发',
    '她染发了', '染发剂', '一头金发', '金发女郎', '金发碧眼', '她的秀发很长', '用护发素', '抹点发胶', '喷发胶', '喷了发胶',
    '戴个发夹', '几根发丝', '满头黑发', '我去理个发', '刚理了发', '理过发了', '理完发就走', '理一次发', '理了个发', '洗个发就睡',
    '请按理发师说的做', '按理发店的规定', '按照理发流程', '她的金发给人很深的印象',
  ])('reads the 发 of a hair word or a split 理发 as fà: %s (#19)', (text) => {
    const fa = lookup(text).find((c) => c.char === '发')!;
    expect([fa.pinyin, fa.zhuyin, fa.hanViet]).toEqual(['fà', 'ㄈㄚˋ', ['phát']]);
  });

  it.each([
    '资金发放', '奖金发放', '基金发行', '股金发放', '现金发给员工', '定金发货', '本金发还', '污染发生', '感染发烧',
    '传染发病', '优秀发言', '作秀发文', '大秀发布', '保护发展', '爱护发素材', '批发胶带', '开发胶合板', '发胶卷', '出发夹带',
    '发夹克', '批发丝绸', '分发丝巾', '给员工发丝巾', '扫黑发现', '天黑发车', '把他拉黑发消息', '乌黑发亮', '脸色发黑发青',
    '清理了发射场', '处理了发现的问题', '总理过发表讲话', '整理一下发言稿', '清洗了发动机', '洗个发财梦', '他洗了发黄的衬衫',
    '洗完发朋友圈', '洗好发我', '按理发工资', '照理发奖金',
  ])('keeps fā where the characters of a hair word only meet: %s (#19)', (text) => {
    const fas = lookup(text).filter((c) => c.char === '发');
    expect(fas.map((c) => c.pinyin)).toEqual(fas.map(() => 'fā'));
  });

  it.each([
    '护发', '发质', '发根', '发梢', '发带', '发箍', '束发', '发量', '发色', '染了发', '剪了发',
    '植发', '发饰', '发膜', '发蜡', '烫了发', '剪个发', '染个发',
    '护发精油', '受损发质很差', '拔掉发根', '戴着发带', '一个发箍', '少女束发', '发量很多', '新发色很好看',
    '做植发手术', '复古发饰', '用发膜', '抹发蜡', '刚染了发', '染一次发', '染完发', '染过发', '去剪了发', '剪过发',
    '剪一下发', '我烫了发', '烫完发', '今日发量很多',
  ])('reads the 发 of more hair words and of a split 染, 剪 or 烫 as fà: %s (#20)', (text) => {
    const fa = lookup(text).find((c) => c.char === '发')!;
    expect([fa.pinyin, fa.zhuyin, fa.hanViet]).toEqual(['fà', 'ㄈㄚˋ', ['phát']]);
  });

  it.each([
    // a hair word
    '保护发展', '爱护发现', '开发质量', '发质量报告', '发质检报告', '出发根据', '发根据', '出发梢公', '开发带动', '发带领',
    '出发箍紧', '结束发言', '一束发光的花', '开发量很大', '群发量', '日发量', '首发量', '开发色情网站', '发色彩照片',
    '发色团', '发色剂', '发质保金', '发质押公告', '种植发展', '开发饰品', '开发膜结构', '开发蜡烛',
    // a split verb
    '大量印染了发给客户', '感染了发烧', '修剪了发现的问题', '剪了发票', '染了发给客户', '剪了发给我', '剪了发到群里',
    '漂染了发往国外', '染了发货', '熨烫了发货', '染了发黄', '剪了发黄的照片', '烫了发红', '洗了发黑的衣服', '视频剪好发朋友圈', '剪完发群里',
  ])('keeps fā where 发 is send or turn next to hair characters: %s (#20)', (text) => {
    const fas = lookup(text).filter((c) => c.char === '发');
    expect(fas.length).toBeGreaterThan(0);
    expect(fas.map((c) => c.pinyin)).toEqual(fas.map(() => 'fā'));
  });

  it.each([
    '收发量', '邮件收发量', '印发量', '核发量', '投发量', '单发量', '递发量', '订单发量', '快递发量', '发带货',
    '每月收发量很大', '公司订单发量', '开始发带货', '正在发带货视频',
    '剪发票', '他剪发票', '裁剪发布', '裁剪发布会', '修剪发布', '剪發票', '裁剪發布',
  ])('keeps fā where 发 sends or issues: %s (#21)', (text) => {
    const fas = lookup(text).filter((c) => c.char === '发' || c.char === '發');
    expect(fas.map((c) => [c.pinyin, c.zhuyin, c.hanViet])).toEqual([['fā', 'ㄈㄚ', ['phát']]]);
  });

  it.each([
    '发根部', '发根部很油', '发量', '发量很多', '今日发量很多', '掉发量', '剪发', '剪了发', '发带货源', '发带货架',
    '剪发票根', '剪发布', '一件剪发布',
  ])('still reads hair as fà next to the words of #21: %s (#21)', (text) => {
    const fa = lookup(text).find((c) => c.char === '发')!;
    expect([fa.pinyin, fa.zhuyin, fa.hanViet]).toEqual(['fà', 'ㄈㄚˋ', ['phát']]);
  });

  it.each([
    '管理发展', '整理发现', '处理发票', '代理发行', '清洗发动机', '经理发言', '总经理发表', '道理发人深省', '清理发射场',
    '合理发展', '请理发言稿', '办理发货', '护理发热病人', '梳洗发呆', '干洗发票', '修理发电机', '心理发育', '管理发',
    '管理發展', '衣服越洗发白', '牛仔裤洗发旧了', '一洗发黄',
  ])('keeps fā when 理 or 洗 belongs to another word than 发: %s (#18)', (text) => {
    const fa = lookup(text).find((c) => c.char === '发' || c.char === '發')!;
    expect(fa.pinyin).toBe('fā');
  });

  it('is reached through lookup, and the pinyin picks the reading', () => {
    const r = lookup('長大');
    expect(r[0]).toMatchObject({ char: '長', pinyin: 'zhǎng', hanViet: ['trưởng'] });
    expect(lookup('銀行的行長').map((c) => c.hanViet[0])).toEqual(['ngân', 'hàng', 'đích', 'hàng', 'trưởng']);
  });

  it('keeps every reading, default first', () => {
    expect(lookup('行')[0]!.hanViet).toEqual(['hành', 'hạnh']);
  });

  it('gives an empty list for what is not Han, and when the pinyin has no row and the character no catch-all', () => {
    expect(lookup('a1,')[0]!.hanViet).toEqual([]);
    expect(hanVietOf('長', null)).toEqual([]);
    expect(hanVietOf('長', 'xyz')).toEqual([]);
    expect(hanVietOf('a', 'a')).toEqual([]);
  });

  it('answers for simplified characters too', () => {
    expect(hanVietOf('长', 'zhǎng')[0]).toBe('trưởng');
    expect(hanVietOf('乐', 'yuè')[0]).toBe('nhạc');
    expect(hanVietOf('这', 'zhè')[0]).toBe('giá');
    expect(hanVietOf('说', 'shuō')[0]).toBe('thuyết');
    expect(lookup('长大')[0]!.hanViet[0]).toBe('trưởng');
  });
});

describe('coverage on the sample sentences (H3)', () => {
  function coverage(texts: string[]) {
    let han = 0;
    let found = 0;
    const missing = new Set<string>();
    for (const text of texts) {
      for (const c of lookup(text)) {
        if (!c.isHan) continue;
        han++;
        if (c.hanViet.length) found++;
        else missing.add(`${c.char}(${c.pinyin})`);
      }
    }
    return { han, found, pct: (found / han) * 100, missing: [...missing] };
  }

  const traditional = coverage(sentences);
  const simplified = coverage(sentences.map((s) => toSimplified(s).join('')));

  it('finds a reading for at least 95% of the characters, traditional and simplified', () => {
    console.log(`hanViet traditional: ${traditional.found}/${traditional.han} = ${traditional.pct.toFixed(1)}%`);
    console.log(`hanViet simplified: ${simplified.found}/${simplified.han} = ${simplified.pct.toFixed(1)}%`);
    if (traditional.missing.length) console.log(`no Hán Việt (traditional): ${traditional.missing.join(' ')}`);
    if (simplified.missing.length) console.log(`no Hán Việt (simplified): ${simplified.missing.join(' ')}`);
    expect(traditional.pct).toBeGreaterThanOrEqual(95);
    expect(simplified.pct).toBeGreaterThanOrEqual(95);
  });
});
