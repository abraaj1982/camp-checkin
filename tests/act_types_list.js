// The first activities list (match / places / number), used only to test the three entry types.
module.exports = [
  { id: 'padel', name: 'بادل', icon: '🏸', com: 'sports', cats: ['7-9'], type: 'match', fixtures: 'A-B,C-D|A-E,C-F|B-E,D-F' },
  { id: 'whisper', name: 'اهمس صح', icon: '🗣️', com: 'sports', cats: ['7-9'], type: 'places', rounds: 7 },
  { id: 'league', name: 'دوري الفتية', icon: '⚽', com: 'sports', cats: ['7-9'], type: 'match', goals: true, fixtures: 'A-B,C-D|A-E,C-F|B-E,D-F' },
  { id: 'nest', name: 'عبي عشك', icon: '🪺', com: 'sports', cats: ['7-9'], type: 'places', rounds: 9 },
  { id: 'dodge', name: 'الكرة الحارقة: الطبيب', icon: '🏐', com: 'sports', cats: ['7-9'], type: 'match' },
  { id: 'auction', name: 'المزاد الكبير', icon: '📦', com: 'cultural', cats: ['7-9', '10-11'], type: 'number', unit: 'نقطة', high: true },
  { id: 'bridge', name: 'جسر التحمل', icon: '🌉', com: 'cultural', cats: ['7-9', '10-11'], type: 'number', unit: 'كجم', high: true, budgetFrom: 'weakest' },
  { id: 'factory', name: 'المصنع', icon: '🏭', com: 'cultural', cats: ['7-9', '10-11'], type: 'number', unit: 'كرة', high: true },
  { id: 'weakest', name: 'الحلقة الأضعف', icon: '🔗', com: 'cultural', cats: ['7-9', '10-11'], type: 'number', unit: 'ريال', high: true },
  { id: 'debate', name: 'نشاط مع اللجنة الدينية', icon: '🎙️', com: 'cultural', cats: ['7-9', '10-11'], type: 'number', unit: 'نقطة', high: true, tentative: true }
];
