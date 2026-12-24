import client from 'prom-client';

// Registry per aplikasi agar mudah diuji dan tidak bocor antar test.
export function createMetrics() {
  const register = new client.Registry();
  client.collectDefaultMetrics({ register });

  const httpRequests = new client.Counter({
    name: 'http_requests_total',
    help: 'Jumlah request HTTP',
    labelNames: ['method', 'route', 'status'],
    registers: [register],
  });
  const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Durasi request HTTP dalam detik',
    labelNames: ['method', 'route'],
    buckets: [0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [register],
  });

  function middleware(req, res, next) {
    const stopTimer = httpDuration.startTimer();
    res.on('finish', () => {
      const route = req.route ? `${req.baseUrl || ''}${req.route.path}` : 'unmatched';
      httpRequests.inc({ method: req.method, route, status: res.statusCode });
      stopTimer({ method: req.method, route });
    });
    next();
  }

  return { register, middleware };
}
