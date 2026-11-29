import os
import sys
import unittest
from unittest.mock import patch

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer

BOT_ROOT = r"C:\Users\DELL\creditlogbot"
sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, BOT_ROOT)
os.environ.update({
    "BOT_TOKEN": "123456:WEB_API_TEST_TOKEN",
    "ADMIN_IDS": "111222333",
    "DB_PATH": ":memory:",
    "CREDITLOG_BACKEND_SECRET": "api-test-secret-value",
    "WEB_ADMIN_USERNAME": "admin@example.com",
    "WEB_ADMIN_PASSWORD": "test-password-that-is-long-enough",
})

import bot
from web_api import register_web_routes


class WebApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        bot.db.execute("DELETE FROM orders")
        bot.db.execute("DELETE FROM stock")
        bot.db.execute("DELETE FROM products")
        product = bot.db.execute(
            "INSERT INTO products(name,description,price,active,category,delivery_type) VALUES(?,?,?,?,?,?)",
            ("API test item", "Seller supplied description stays intact.", 1250, 1, "AI Tools", "manual"),
        )
        self.product_id = product.lastrowid
        app = web.Application()
        register_web_routes(app, vars(bot))
        self.client = TestClient(TestServer(app))
        await self.client.start_server()
        self.headers = {"X-CreditLog-Backend-Secret": "api-test-secret-value"}

    async def asyncTearDown(self):
        await self.client.close()

    async def test_backend_proxy_secret_required(self):
        response = await self.client.get("/api/products")
        self.assertEqual(response.status, 401)

    async def test_guest_product_and_quote_read_shared_bot_data(self):
        response = await self.client.get("/api/products", headers=self.headers)
        body = await response.json()
        self.assertEqual(response.status, 200)
        self.assertEqual(body["data"][0]["description"], "Seller supplied description stays intact.")
        product_id = body["data"][0]["id"]
        quote = await self.client.post("/api/orders/quote", headers=self.headers, json={"productId": product_id, "quantity": 2, "currency": "USD"})
        quote_body = await quote.json()
        self.assertEqual(quote_body["totalUsd"], 25.0)

    async def test_guest_order_uses_shared_stock_and_selected_option_price(self):
        bot.db.execute("UPDATE products SET web_options_json=?,web_duration=? WHERE id=?", ('[{"duration":"Annual","usdPrice":22.5}]', "Annual", self.product_id))
        bot.db.execute("INSERT INTO stock(product_id,payload,sold) VALUES(?,'delivery-code',0)", (self.product_id,))
        bot.save_bank_accounts([{"bank_name": "Test Bank", "account_number": "1234567890", "account_name": "CreditLog"}])
        response = await self.client.post("/api/orders/create", headers=self.headers, json={
            "productId": self.product_id, "duration": "Annual", "quantity": 1, "customerName": "Test Buyer",
            "customerEmail": "buyer@example.com", "customerPhone": "+2348000000000",
            "deliveryContact": "buyer@example.com", "productSpecificInfo": "Workspace name",
            "gateway": "bank", "currency": "NGN",
        })
        result = await response.json()
        self.assertEqual(response.status, 201)
        self.assertEqual(result["order"]["plan"], "Annual")
        self.assertEqual(result["order"]["totalUsd"], 22.5)
        self.assertTrue(result["order"]["accessToken"])
        row = bot.db.execute("SELECT customer_notes,delivery_contact,web_plan FROM orders WHERE id=?", (result["order"]["botOrderId"],)).fetchone()
        self.assertEqual(tuple(row), ("Workspace name", "buyer@example.com", "Annual"))

    async def test_analytics_returns_dashboard_shape(self):
        login = await self.client.post("/api/admin/login", headers=self.headers, json={"username": "admin@example.com", "password": "test-password-that-is-long-enough"})
        token = (await login.json())["token"]
        response = await self.client.get("/api/admin/analytics?timeframe=7d", headers={**self.headers, "Authorization": f"Bearer {token}"})
        result = await response.json()
        self.assertEqual(response.status, 200)
        self.assertIn("totalSalesNgn", result["kpis"])
        self.assertEqual(len(result["chart"]["points"]), 7)

    async def test_admin_catalog_export_and_shared_category_controls(self):
        login = await self.client.post("/api/admin/login", headers=self.headers, json={"username": "admin@example.com", "password": "test-password-that-is-long-enough"})
        token = (await login.json())["token"]
        headers = {**self.headers, "Authorization": f"Bearer {token}"}
        category = await self.client.post("/api/admin/categories", headers=headers, json={"key": "web-test", "name": "Web Test", "icon": "🧪", "sortOrder": 9})
        self.assertEqual(category.status, 200)
        exported = await self.client.get("/api/admin/export/products.csv", headers=headers)
        self.assertEqual(exported.status, 200)
        self.assertIn(b"Seller supplied description stays intact.", await exported.read())
        backup = await self.client.get("/api/admin/export/backup", headers=headers)
        self.assertEqual(backup.status, 200)
        self.assertTrue((await backup.read()).startswith(b"SQLite format 3"))

    async def test_admin_login_and_routes_require_session(self):
        denied = await self.client.get("/api/admin/inventory", headers=self.headers)
        self.assertEqual(denied.status, 401)
        login = await self.client.post("/api/admin/login", headers=self.headers, json={"username": "admin@example.com", "password": "test-password-that-is-long-enough"})
        body = await login.json()
        self.assertEqual(login.status, 200)
        inventory = await self.client.get("/api/admin/inventory", headers={**self.headers, "Authorization": f"Bearer {body['token']}"})
        self.assertEqual(inventory.status, 200)

    async def test_payment_cannot_be_verified_without_order_receipt_token(self):
        cur = bot.db.execute("INSERT INTO orders(user_id,product_id,product_name,price,quantity,status,customer_email,payment_method,invoice_id) VALUES(0,1,'API test item',1250,1,'pending','customer@example.com','bachs','fake-session')")
        response = await self.client.post("/api/payment/verify", headers=self.headers, json={"orderId": f"#CL-{cur.lastrowid}", "reference": "fake-session"})
        self.assertEqual(response.status, 403)
        order = bot.db.execute("SELECT status FROM orders WHERE id=?", (cur.lastrowid,)).fetchone()
        self.assertEqual(order["status"], "pending")

    async def test_order_details_require_receipt_token(self):
        import hashlib
        token = "test-order-receipt-secret"
        cur = bot.db.execute(
            "INSERT INTO orders(user_id,product_id,product_name,price,quantity,status,customer_email,customer_name,web_order_token_hash) VALUES(0,1,'API test item',1250,1,'pending','private@example.com','Private Customer',?)",
            (hashlib.sha256(token.encode()).hexdigest(),),
        )
        url = f"/api/orders/track?id=%23CL-{cur.lastrowid}&email=private%40example.com"
        denied = await self.client.get(url, headers=self.headers)
        self.assertEqual(denied.status, 404)
        allowed = await self.client.get(url, headers={**self.headers, "X-Order-Access": token})
        self.assertEqual(allowed.status, 200)
        body = await allowed.json()
        self.assertEqual(body["data"][0]["customerEmail"], "private@example.com")

    async def test_cryptobot_gateway_rejected(self):
        response = await self.client.post("/api/orders/create", headers=self.headers, json={
            "productId": self.product_id, "quantity": 1, "customerName": "Test Buyer",
            "customerEmail": "buyer@example.com", "customerPhone": "+2348000000000",
            "gateway": "cryptobot", "currency": "USD",
        })
        self.assertEqual(response.status, 422)

    async def test_bachs_order_creation_returns_checkout_url(self):
        captured = {}

        async def fake_init_bachs(order_id, total, name, email, uid, qty, success_url_override=None, cancel_url_override=None):
            captured["success_url"] = success_url_override
            captured["cancel_url"] = cancel_url_override
            return True, {
                "checkout_id": "cs_bachs_test_123",
                "checkout_url": "https://checkout.bachs.io/c/cs_bachs_test_123",
                "status": "open",
                "amount": "12.50",
                "currency": "USD",
            }

        with patch.object(bot, "initialize_bachs_transaction", side_effect=fake_init_bachs), \
             patch.dict(os.environ, {"WEB_SUCCESS_URL": "", "WEB_CANCEL_URL": "", "WEB_STORE_URL": "https://creditlog.com"}):
            response = await self.client.post("/api/orders/create", headers=self.headers, json={
                "productId": self.product_id, "quantity": 1, "customerName": "Test Buyer",
                "customerEmail": "buyer@example.com", "customerPhone": "+2348000000000",
                "gateway": "bachs", "currency": "USD",
            })
        result = await response.json()
        self.assertEqual(response.status, 201)
        self.assertEqual(result["order"]["checkoutUrl"], "https://checkout.bachs.io/c/cs_bachs_test_123")
        self.assertTrue(captured["success_url"].startswith("https://creditlog.com/success.html?orderId="))
        self.assertEqual(captured["cancel_url"], "https://creditlog.com/payment.html")

    async def test_customer_phone_validates_international_e164_per_country(self):
        bot.save_bank_accounts([{"bank_name": "Test Bank", "account_number": "1234567890", "account_name": "CreditLog"}])
        base_payload = {
            "productId": self.product_id, "quantity": 1, "customerName": "Test Buyer",
            "customerEmail": "buyer@example.com", "gateway": "bank", "currency": "USD",
        }
        for bad_phone in (
            "", "08000000000", "2348000000000", "+034800000000",
            "+2341234", "+234801234567899", "+2348000abc000",
            "+99912345678", "+2341000000000", "+447700900077",
        ):
            res = await self.client.post("/api/orders/create", headers=self.headers, json={**base_payload, "customerPhone": bad_phone})
            self.assertEqual(res.status, 422, f"Expected 422 for phone {bad_phone!r}")

        wa_bad = await self.client.post("/api/orders/create", headers=self.headers, json={
            **base_payload, "customerPhone": "+2348012345678", "deliveryChannel": "WhatsApp", "deliveryContact": "08001112222",
        })
        self.assertEqual(wa_bad.status, 422)

        for raw_phone, raw_wa, expected_phone, expected_wa in (
            ("+234 800-000-0000", "+234 800-111-2222", "+2348000000000", "+2348001112222"),
            ("+44 7712 345678", "+1 (415) 555-2671", "+447712345678", "+14155552671"),
            ("+62 812-3456-78901", "+49 1512 3456789", "+62812345678901", "+4915123456789"),
        ):
            spaced_ok = await self.client.post("/api/orders/create", headers=self.headers, json={
                **base_payload, "customerPhone": raw_phone, "deliveryChannel": "WhatsApp", "deliveryContact": raw_wa,
            })
            self.assertEqual(spaced_ok.status, 201, f"Expected 201 for {raw_phone!r} / {raw_wa!r}")
            body = await spaced_ok.json()
            self.assertEqual(body["order"]["customerPhone"], expected_phone)
            self.assertEqual(body["order"]["deliveryContact"], expected_wa)


if __name__ == "__main__":
    unittest.main()
