// 语音合成用的语气标记（如 (breath)、(chuckle)、<#0.5#>）只给 TTS 读，显示文字时去掉；存下来的原文不动
const TAG = String.raw`(?:[(（](?:laughs|chuckle|coughs|clear-throat|groans|breath|pant|inhale|exhale|gasps|sniffs|sighs|snorts|burps|lip-smacking|humming|hissing|emm|whistles|sneezes|crying|applause)[)）]|<#\d+(?:\.\d+)?#>)`;
const AT_LINE_START = new RegExp(`^(?:${TAG}[ \\t]*)+`, "gim");
const INLINE = new RegExp(`[ \\t]*${TAG}`, "gi");

// 只清掉标记和它旁边的空格，其它缩进（代码块、嵌套列表）保持原样
export const stripSpeechTags = (text: string) => text.replace(AT_LINE_START, "").replace(INLINE, "");
