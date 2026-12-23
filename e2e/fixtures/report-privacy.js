// Keep credential-bearing tests out of recorded artifacts and clear controlled
// password values that may be restored after a rejected submission.
function protectLoginReports(test) {
  test.use({ trace: 'off', screenshot: 'off', video: 'off' });
  test.afterEach(async ({ page }) => {
    await page.locator('input[name="password"]').evaluateAll(inputs => {
      for (const input of inputs) input.value = '';
    });
  });
}

module.exports = { protectLoginReports };
