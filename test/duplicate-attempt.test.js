// Extracts mergeDuplicateAttempts from app.js and runs the duplicate-attempt scenario.
const fs = require('fs');

function extractFn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('not found: ' + name);
  let depth = 0, i = src.indexOf('{', start);
  const from = i;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return src.slice(start, i);
}

const app = fs.readFileSync('/workspace/exams/app.js', 'utf8');
const exam = fs.readFileSync('/workspace/exams/exam.js', 'utf8');

const mergeSrc = extractFn(app, 'mergeDuplicateAttempts');
const sameSrc = extractFn(exam, 'sameAttempt');
const recordAttemptSrc = extractFn(app, 'recordAttempt');

const sandbox = {};
const fn = new Function('sandbox', `
  ${mergeSrc}
  ${sameSrc}
  sandbox.mergeDuplicateAttempts = mergeDuplicateAttempts;
  sandbox.sameAttempt = sameAttempt;
`);
// sameAttempt closes over attemptId/examId/studentId — provide them as globals
const runMerge = new Function('list', mergeSrc + '\nreturn mergeDuplicateAttempts(list);');

// ---- the real state found on the student's device (same attempt id, two records) ----
const id = 'at-mye9gaek01qpc';
const fromExamPage = {           // written by exam.js recordLocal -> submit
  id, examId: 'science-full', subjectId: 'science',
  title: 'المنهج كله: علوم — الوحدات ١–٤ (امتحان شامل)',
  subject: 'علوم', count: 50, countWord: 'سؤال',
  startedAt: '2027-01-02T10:26:00.000Z', submittedAt: '2027-01-02T10:26:34.000Z',
  dueAt: '2027-01-02T10:26:00.000Z', seenAt: null,
  studentId: 'stmye9fxju8448e943f87aa6ff36d13b9b', name: 'Aly Mohamed Shaban',
  score: 48, total: 50, wrong: ['7', '36'],
  review: [{ n: 7, text: '...', correct: '...', picked: '...', unanswered: false }],
  answers: { 7: 'ب', 36: 'أ' },
  submit: { action: 'submit' }, sendState: 'sent', sentAt: '2027-01-02T10:26:40.000Z'
};
const fromSite = {               // written by app.js recordAttempt -> start
  id, examId: 'science-full', subjectId: 'science',
  title: 'المنهج كله: علوم — الوحدات ١–٤',
  subject: 'علوم', count: 50, countWord: 'سؤال',
  startedAt: '2027-01-02T10:10:00.000Z',
  score: 48, total: 50, wrong: ['7', '36'],   // filled by syncScores from the sheet
  seenAt: null, name: 'Aly Mohamed Shaban'
};

const before = [fromExamPage, JSON.parse(JSON.stringify(fromSite))];
console.log('before: cards =', before.length, '| has answers:', before.map(a => !!a.answers));

const after = runMerge(JSON.parse(JSON.stringify(before)));
console.log('after : cards =', after.length);
const card = after[0];
const checks = {
  oneCard: after.length === 1,
  keepsAnswers: !!card.answers && card.answers[7] === 'ب',
  keepsReview: Array.isArray(card.review) && card.review.length === 1,
  keepsScore: card.score === 48 && card.total === 50,
  keepsWrong: JSON.stringify(card.wrong) === JSON.stringify(['7', '36']),
  keepsStudentId: card.studentId === 'stmye9fxju8448e943f87aa6ff36d13b9b',
  keepsSubmitTime: card.submittedAt === '2027-01-02T10:26:34.000Z',
  earliestStart: card.startedAt === '2027-01-02T10:10:00.000Z',
  sentState: card.sendState === 'sent'
};
console.log(checks);
console.log('all pass:', Object.values(checks).every(Boolean));

// unchanged list -> null (no needless writes)
const single = [JSON.parse(JSON.stringify(fromExamPage))];
console.log('single record returns null:', runMerge(single) === null);

// distinct attempts are never merged (null = nothing changed)
const twoDifferent = [JSON.parse(JSON.stringify(fromExamPage)), Object.assign(JSON.parse(JSON.stringify(fromSite)), { id: 'at-other123' })];
console.log('different ids stay separate:', runMerge(twoDifferent) === null);

// ---- exam.js matching: a site record with no studentId is adopted, not duplicated ----
function makeSame(attemptId, examId, studentId) {
  return new Function('attemptId', 'examId', 'studentId', sameSrc + '\nreturn sameAttempt;')(attemptId, examId, studentId);
}
const match = makeSame(id, 'science-full', 'stmye9fxju8448e943f87aa6ff36d13b9b');
const legacy = { id, examId: 'science-full' };                        // old placeholder, no studentId
const otherStudent = { id, examId: 'science-full', studentId: 'st-someone-else-000000' };
const otherExam = { id, examId: 'social-full' };
console.log({
  adoptsLegacy: match(legacy) === true,
  rejectsOtherStudent: match(otherStudent) === false,
  rejectsOtherExam: match(otherExam) === false,
  acceptsSameStudent: match({ id, examId: 'science-full', studentId: 'stmye9fxju8448e943f87aa6ff36d13b9b' }) === true
});
