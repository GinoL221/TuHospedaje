// @ts-check
const { test, expect } = require('../fixtures/fixtures');
const LoginPage = require('../pages/LoginPage');

// Real tabs in one browser context; every API answer is simulated, including
// the session that both tabs share.
const reservation = (id, lodgingName) => ({
  id,
  lodgingId: 10,
  lodgingName,
  city: 'Bariloche',
  status: 'CONFIRMED',
  checkIn: '2099-07-01',
  checkOut: '2099-07-04',
  totalPrice: 180000,
});
const accounts = {
  ana: {
    user: { id: 1, firstName: 'Ana', lastName: 'Prueba', email: 'ana@example.com', role: 'USER' },
    reservations: [reservation(1, 'Reserva de Ana')],
  },
  beto: {
    user: { id: 2, firstName: 'Beto', lastName: 'Prueba', email: 'beto@example.com', role: 'USER' },
    reservations: [reservation(2, 'Reserva de Beto')],
  },
};

async function openTwoTabs(context, baseURL) {
  let session = 'ana';
  await context.addCookies([{ name: 'XSRF-TOKEN', value: 'synthetic', url: baseURL }]);
  await context.route(/\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (status, body) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/auth/login')) {
      session = 'beto';
      return json(200, accounts.beto.user);
    }
    if (path.endsWith('/auth/logout')) {
      session = '';
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith('/auth/csrf')) return json(200, {});
    if (path.endsWith('/auth/me') || path.endsWith('/reservations/my')) {
      if (!session) return json(401, { error: 'Sin sesión' });
      return json(200, path.endsWith('/auth/me') ? accounts[session].user : accounts[session].reservations);
    }
    if (path.endsWith('/auth/refresh')) return json(401, { error: 'Sin sesión' });
    return json(200, []);
  });
  const oldTab = await context.newPage();
  await oldTab.goto('/my-reservations');
  await expect(oldTab.getByText('Reserva de Ana')).toBeVisible();
  return { oldTab, newTab: await context.newPage() };
}

test.describe('Session shared by two tabs', () => {
  test('the old tab shows the new account after signing in elsewhere', async ({ context, baseURL }) => {
    const { oldTab, newTab } = await openTwoTabs(context, baseURL);
    await newTab.goto('/login');
    await new LoginPage(newTab).login('beto@example.com', 'Synthetic1');

    await expect(oldTab.getByText('Reserva de Beto')).toBeVisible();
    await expect(oldTab.getByText('Reserva de Ana')).toHaveCount(0);
  });

  test('the old tab leaves the private page after signing out elsewhere', async ({ context, baseURL }) => {
    const { oldTab, newTab } = await openTwoTabs(context, baseURL);
    await newTab.goto('/');
    await newTab.getByRole('button', { name: 'Cerrar sesión' }).click();

    await expect(oldTab).toHaveURL(/\/login$/);
    await expect(oldTab.getByText('Reserva de Ana')).toHaveCount(0);
  });
});
