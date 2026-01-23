# CPX Research Integration Setup Guide

## ✅ Completed Steps

### 1. Firebase Function Created
The `offerwallPostback` function has been added to `/function/index.js` and handles:
- Receiving postback notifications from CPX Research
- Validating required parameters (user_id, reward_amount)
- Updating user balance in Firestore
- Recording transactions

### 2. Dashboard Integration Complete
The dashboard.html already includes:
- CPX Research offerwall iframe integration
- App ID: `31088`
- User ID and email passing
- Proper URL construction

---

## 🎯 Next Steps - CPX Research Dashboard Configuration

### Step 1: Deploy Your Firebase Function

Before configuring CPX Research, you need to deploy your function:

```bash
cd function
firebase deploy --only functions:offerwallPostback
```

After deployment, you'll get a URL like:
```
https://us-central1-[YOUR-PROJECT-ID].cloudfunctions.net/offerwallPostback
```

### Step 2: Configure Postback URL in CPX Research Dashboard

Based on your screenshots, follow these steps:

1. **Log into CPX Research Dashboard** at https://offers.cpx-research.com

2. **Navigate to Settings** → **Postback Settings**

3. **Enter the Postback URL**:
   ```
   https://us-central1-[YOUR-PROJECT-ID].cloudfunctions.net/offerwallPostback?user_id={user_id}&trans_id={trans_id}&currency_amount={currency_amount}&reward_amount={reward_amount}&survey_id={survey_id}&status={status}
   ```

4. **Configure Parameters**:
   - `{user_id}` - Your user's unique identifier
   - `{trans_id}` - Transaction ID from CPX
   - `{currency_amount}` - Amount in your local currency
   - `{reward_amount}` - Points/rewards to credit
   - `{survey_id}` - Survey identifier
   - `{status}` - Completion status

5. **Save Settings**

6. **Test the Postback**:
   - Click the red "Click here to test Postback" button
   - Verify it returns "Success" ✅

### Step 3: Get Your App ID

According to your code, you're using App ID: `31088`

To verify or get your App ID:
1. Go to the "INFO" tab in CPX Research dashboard
2. Copy your App ID
3. If it's different from `31088`, update line 591 in `dashboard.html`:
   ```javascript
   const cpxAppId = 'YOUR_ACTUAL_APP_ID';
   ```

---

## 📋 Expected Postback Parameters from CPX Research

Your function expects these query parameters:

| Parameter | Description | Required |
|-----------|-------------|----------|
| `user_id` | User's unique ID | ✅ Yes |
| `reward_amount` | Points to credit | ✅ Yes |
| `trans_id` | Transaction ID | No |
| `currency_amount` | Currency value | No |
| `survey_id` | Survey identifier | No |
| `status` | Completion status | No |

---

## 🔒 Security Considerations

### Optional: Add Secret Key Validation

For additional security, you can add a secret key validation:

1. Generate a random secret key
2. Add it to your Firebase function environment:
   ```bash
   firebase functions:config:set cpx.secret="YOUR_SECRET_KEY"
   ```

3. Update the function to validate the secret (add to the query parameters):
   ```javascript
   const { secret } = req.query;
   const expectedSecret = functions.config().cpx.secret;
   
   if (secret !== expectedSecret) {
     res.status(403).send('Unauthorized');
     return;
   }
   ```

4. Update your postback URL to include `&secret=YOUR_SECRET_KEY`

---

## 🧪 Testing the Integration

### Manual Test:
Once deployed, test with a direct GET request:

```bash
curl "https://us-central1-[YOUR-PROJECT-ID].cloudfunctions.net/offerwallPostback?user_id=test_user_123&reward_amount=10.50&trans_id=txn_456&survey_id=survey_789"
```

Expected response: `1` (success)

### Check Firestore:
1. Open Firebase Console → Firestore Database
2. Check `users` collection for user document
3. Check `transactions` collection for transaction record

### Live Test:
1. Log into your dashboard
2. Complete a survey on CPX Research offerwall
3. Check if your balance increases
4. Verify transaction appears in your history

---

## 📊 Data Flow

```
User completes survey on CPX Research
         ↓
CPX Research sends postback to your function
         ↓
Function validates parameters
         ↓
Function updates Firestore:
  - users/{user_id}/balance
  - users/{user_id}/totalEarned
  - transactions/{transaction_id}
         ↓
User sees updated balance in dashboard
```

---

## 🐛 Troubleshooting

### Postback not working?
1. Check Firebase Functions logs: `firebase functions:log`
2. Verify postback URL is correct in CPX dashboard
3. Test the postback manually with curl
4. Check Firestore security rules allow writes

### Balance not updating?
1. Check Firebase console → Functions → Logs
2. Verify `user_id` matches your Firebase Auth UID
3. Check Firestore for user document and transactions

### Common Issues:
- **403 Error**: Check CORS settings and authentication
- **400 Error**: Missing required parameters
- **500 Error**: Check function logs for details

---

## 📝 Summary

Your CPX Research integration is **READY**! 

**To complete setup:**
1. Deploy the Firebase function
2. Copy the deployed function URL
3. Configure it in CPX Research dashboard as shown in your screenshot
4. Test the postback
5. Start earning! 🎉

---

**Need help?** Check Firebase Functions logs or CPX Research documentation.
