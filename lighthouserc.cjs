// Lighthouse au-dessus de 95 sur les quatre axes (exigence « Qualité » du plan).
module.exports = {
  ci: {
    collect: {
      staticDistDir: './dist',
      url: ['http://localhost/secretsanta/', 'http://localhost/secretsanta/en/'],
      numberOfRuns: 5,
      settings: { chromeFlags: '--no-sandbox --headless=new --disable-dev-shm-usage' },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
        'categories:accessibility': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
        'categories:best-practices': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
        'categories:seo': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
      },
    },
    upload: { target: 'filesystem', outputDir: './.lighthouseci-rapports' },
  },
}
