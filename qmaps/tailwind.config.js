module.exports = {
  content: [
    "./index.html",
    "./js/**/*.js"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'card': '0 4px 20px -2px rgba(15, 23, 42, 0.06)',
        'login-card': '0 10px 35px -5px rgba(15, 23, 42, 0.08)',
        'header': '0 4px 16px -2px rgba(29, 78, 216, 0.28)',
        'nav': '0 -4px 16px -2px rgba(15, 23, 42, 0.06)',
      }
    }
  }
};
