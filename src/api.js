
import { API_URL } from './config.js';

let callbackCounter = 0;

function jsonp(action, params = {}) {
  return new Promise((resolve, reject) => {
    const callbackName =
      `amsaCallback_${Date.now()}_${++callbackCounter}`;

    const url = new URL(API_URL);

    url.searchParams.set('action', action);
    url.searchParams.set('callback', callbackName);
    url.searchParams.set('_', Date.now().toString());

    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.set(key, String(value));
    });

    const script = document.createElement('script');
    script.src = url.toString();
    script.async = true;

    let timeout;

    const cleanup = () => {
      delete window[callbackName];
      script.remove();

      if (timeout) {
        clearTimeout(timeout);
      }
    };

    window[callbackName] = (data) => {
      cleanup();

      if (!data || data.success !== true) {
        reject(new Error(data?.error || 'Request failed.'));
        return;
      }

      resolve(data);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error('Could not connect to the AMSA server.'));
    };

    timeout = setTimeout(() => {
      cleanup();
      reject(new Error('Request timed out. Please try again.'));
    }, 15000);

    document.body.appendChild(script);
  });
}

export const api = {
  login: (studentId) =>
    jsonp('login', { AmsaStudentId: studentId }),

  getEvents: (studentId) =>
    jsonp('events', { AmsaStudentId: studentId }),

  getAdminOverview: (studentId) =>
    jsonp('adminOverview', { AmsaStudentId: studentId }),

  getRankings: (studentId) =>
    jsonp('rankings', { AmsaStudentId: studentId })
};
