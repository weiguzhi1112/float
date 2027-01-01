type P = { at: number; comments: string[]; photo?: string; sealed?: boolean; place?: string };

/** 称号、勋章、关注者和等级都从自己的日记里现算，不另外存数据 */
export function icityHonor(mine: P[], names: string[]) {
  const followers = names.filter(n => mine.some(p => p.comments.some(c => c.startsWith(`${n}：`))));
  const days = new Set(mine.map(p => new Date(p.at).toDateString())).size;
  const replies = mine.reduce((sum, p) => sum + p.comments.filter(c => names.some(n => c.startsWith(`${n}：`))).length, 0);
  const medal = (name: string, how: string, have: number, need: number) => ({ name, how, have: Math.min(have, need), need, done: have >= need });
  const medals = [
    medal("第一篇", "写下第一篇日记", mine.length, 1),
    medal("七日记录", "在 7 个不同的日子写日记", days, 7),
    medal("摄影师", "发 5 篇带照片的日记", mine.filter(p => p.photo).length, 5),
    medal("足迹", "发 5 篇带地点的日记", mine.filter(p => p.place).length, 5),
    medal("时间收藏家", "封存 3 篇日记", mine.filter(p => p.sealed).length, 3),
    medal("有人回应", "收到角色的 10 条回复", replies, 10),
  ];
  const titles = [
    { name: "新市民", done: true },
    { name: "记录者", done: mine.length >= 10 },
    { name: "常住居民", done: days >= 30 },
    { name: "人气市民", done: replies >= 30 },
  ];
  return { followers, medals, titles, level: 1 + Math.floor(mine.length / 5), toNext: 5 - (mine.length % 5) };
}
