export function buildOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'WorkPulse API',
      version: '1.0.0',
      description: 'RESTful API for WorkPulse project and team management.',
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    paths: {
      '/api/health': {
        get: { summary: 'Health check', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/send-otp': {
        post: { summary: 'Send 6-digit email verification code', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/verify-otp': {
        post: { summary: 'Verify email OTP code', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/register': {
        post: { summary: 'Register with verified OTP', responses: { 201: { description: 'Created' } } },
      },
      '/api/auth/login': {
        post: { summary: 'Sign in with email and password', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/forgot-password': {
        post: { summary: 'Request password reset code', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/reset-password': {
        post: { summary: 'Reset password using code', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/refresh': {
        post: { summary: 'Rotate refresh token', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/logout': {
        post: { summary: 'Revoke session and logout', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/me': {
        get: {
          summary: 'Get authenticated profile',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'OK' }, 401: { description: 'Unauthorized' } },
        },
      },
      '/api/projects': {
        get: {
          summary: 'List projects (supports page, limit, search)',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'OK' } },
        },
      },
      '/api/tasks': {
        get: {
          summary: 'List tasks (supports page, limit, status, priority, search)',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'OK' } },
        },
      },
      '/api/team': {
        get: {
          summary: 'List team members',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'OK' } },
        },
      },
    },
  };
}
