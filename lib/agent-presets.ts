// 代操作的现成用法：手机上装了哪个应用就显示哪个。支付、银行、系统类应用原生层会拦下，这里不列
export type AgentPreset = { label: string; pkgs: string[]; tasks: string[] };

export const AGENT_PRESETS: AgentPreset[] = [
    { label: "微信", pkgs: ["com.tencent.mm"], tasks: ["打开和〔名字〕的聊天，看看说了什么，帮我回一句〔内容〕", "看看朋友圈最新几条，挑有意思的跟我说说"] },
    { label: "QQ", pkgs: ["com.tencent.mobileqq", "com.tencent.tim"], tasks: ["打开和〔名字〕的聊天，帮我回一句〔内容〕"] },
    { label: "网易云音乐", pkgs: ["com.netease.cloudmusic"], tasks: ["搜〔歌名〕并播放", "挑一首你想让我听的歌放给我"] },
    { label: "QQ音乐", pkgs: ["com.tencent.qqmusic"], tasks: ["搜〔歌名〕并播放"] },
    { label: "哔哩哔哩", pkgs: ["tv.danmaku.bili"], tasks: ["搜〔关键词〕，挑一个视频打开", "看看首页推荐，挑一个你觉得我会喜欢的"] },
    { label: "抖音", pkgs: ["com.ss.android.ugc.aweme"], tasks: ["刷几条视频，跟我说说看到了什么"] },
    { label: "小红书", pkgs: ["com.xingin.xhs"], tasks: ["搜〔关键词〕，看几篇笔记帮我总结一下"] },
    { label: "微博", pkgs: ["com.sina.weibo"], tasks: ["看看热搜，挑几条跟我聊聊"] },
    { label: "知乎", pkgs: ["com.zhihu.android"], tasks: ["搜〔问题〕，看几个回答后告诉我结论"] },
    { label: "高德地图", pkgs: ["com.autonavi.minimap"], tasks: ["查一下去〔地点〕怎么走、要多久"] },
    { label: "百度地图", pkgs: ["com.baidu.BaiduMap"], tasks: ["查一下去〔地点〕怎么走、要多久"] },
    { label: "美团", pkgs: ["com.sankuai.meituan"], tasks: ["看看附近有什么好吃的，挑三家告诉我，不要下单"] },
    { label: "时钟", pkgs: ["com.android.deskclock", "com.google.android.deskclock", "com.sec.android.app.clockpackage"], tasks: ["帮我定一个〔时间〕的闹钟"] },
    { label: "日历", pkgs: ["com.android.calendar", "com.google.android.calendar", "com.samsung.android.calendar"], tasks: ["在〔日期时间〕添加日程：〔事情〕", "看看我今天和明天有什么安排"] },
    { label: "浏览器", pkgs: ["com.android.chrome", "com.microsoft.emmx", "com.android.browser", "mark.via"], tasks: ["搜一下〔问题〕，告诉我结果"] },
];
