// 语音合成用的语气标记（如 (breath)、(chuckle)、<#0.5#>）只给 TTS 读，显示文字时去掉；存下来的原文不动
const TAGS = /[ \t]*(?:[(（](?:laughs|chuckle|coughs|clear-throat|groans|breath|pant|inhale|exhale|gasps|sniffs|sighs|snorts|burps|lip-smacking|humming|hissing|emm|whistles|sneezes|crying|applause)[)）]|<#\d+(?:\.\d+)?#>)/gi;

export const stripSpeechTags = (text: string) => text.replace(TAGS, "").replace(/^[ \t]+/gm, "");
