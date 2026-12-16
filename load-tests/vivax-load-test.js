import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

export const options = {
  stages: [
    { duration: '15s', target: 10 },
    { duration: '30s', target: 25 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4000/api/v1';
const FACULTY_EMAIL = __ENV.FACULTY_EMAIL || 'faculty1@vivax.edu';
const STUDENT_EMAIL = __ENV.STUDENT_EMAIL || 'student01@vivax.edu';
const PASSWORD = __ENV.TEST_PASSWORD || 'VivaX@Dev2026!';

const authDuration = new Trend('vivax_auth_ms');
const questionDuration = new Trend('vivax_questions_ms');
const errorRate = new Rate('vivax_errors');

export default function () {
  let facultyToken = '';
  let studentToken = '';
  let activeExamId = '';

  group('Authentication', () => {
    const res = http.post(
      `${BASE_URL}/auth/login`,
      JSON.stringify({ email: FACULTY_EMAIL, password: PASSWORD }),
      { headers: { 'Content-Type': 'application/json' } }
    );
    authDuration.add(res.timings.duration);
    const ok = check(res, {
      'faculty login 200': (r) => r.status === 200,
    });
    errorRate.add(!ok);
    if (ok) {
      facultyToken = res.json('data.accessToken');
    }
  });

  if (facultyToken) {
    group('Question Bank Retrieval', () => {
      const res = http.get(`${BASE_URL}/questions?page=1&limit=20`, {
        headers: { Authorization: `Bearer ${facultyToken}` },
      });
      questionDuration.add(res.timings.duration);
      const ok = check(res, {
        'questions status 200': (r) => r.status === 200,
      });
      errorRate.add(!ok);
    });
  }

  group('Student Exam Session & Result Flow', () => {
    const stuLogin = http.post(
      `${BASE_URL}/auth/login`,
      JSON.stringify({ email: STUDENT_EMAIL, password: PASSWORD }),
      { headers: { 'Content-Type': 'application/json' } }
    );
    if (stuLogin.status === 200) {
      studentToken = stuLogin.json('data.accessToken');
      const examsRes = http.get(`${BASE_URL}/exams?page=1&limit=10`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      if (examsRes.status === 200) {
        const exams = examsRes.json('data') || [];
        const active = exams.find((e) => e.status === 'ACTIVE');
        if (active) activeExamId = active.id;
      }

      if (activeExamId) {
        const startRes = http.post(`${BASE_URL}/exams/${activeExamId}/start`, null, {
          headers: { Authorization: `Bearer ${studentToken}` },
        });
        check(startRes, {
          'session start or resume': (r) => r.status === 200 || r.status === 201 || r.status === 409,
        });
        if (startRes.status === 200 || startRes.status === 201) {
          const sessionId = startRes.json('data.id');
          const sq = (startRes.json('data.sessionQuestions') || [])[0];
          if (sessionId && sq) {
            const saveRes = http.put(
              `${BASE_URL}/sessions/${sessionId}/answers/${sq.id}`,
              JSON.stringify({ answerText: 'k6 load test answer' }),
              {
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${studentToken}`,
                },
              }
            );
            check(saveRes, {
              'save answer ok or locked': (r) => r.status === 200 || r.status === 409,
            });
          }
        }
      }

      const historyRes = http.get(`${BASE_URL}/sessions/history`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      check(historyRes, { 'history 200': (r) => r.status === 200 });
    }
  });

  sleep(1);
}
