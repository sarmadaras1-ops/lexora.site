const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { Resend } = require('resend');

admin.initializeApp();
const resend = new Resend('re_29BgFua3_LML05TyH1X1f59bJb8p6YsWH');

exports.sendMagicLink = functions.https.onRequest(async (req, res) => {
  // Enable CORS
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const { email } = req.body;
    
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    console.log('Sending magic link to:', email);

    // Generate secure token
    const customToken = await admin.auth().createCustomToken(email);
    
    // Create magic link
    const magicLink = `https://lexoralex.github.io/lexora.site/dashboard.html?token=${customToken}&email=${encodeURIComponent(email)}`;

    console.log('Magic link created:', magicLink);

    // Send email via Resend
    const { data, error } = await resend.emails.send({
      from: 'Lexora <lexoralexhelp@gmail.com>',
      to: [email],
      subject: 'Your Magic Login Link 🔐 - Lexora',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #333; text-align: center;">Welcome to Lexora! 👋</h2>
          <p style="font-size: 16px; color: #555;">Click the button below to access your dashboard:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${magicLink}" 
               style="background-color: #0070f3; color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; font-size: 16px; font-weight: bold; display: inline-block;">
              Access Your Dashboard
            </a>
          </div>
          <p style="color: #666; font-size: 14px;">
            Or copy and paste this link in your browser:<br>
            <code style="background: #f5f5f5; padding: 10px; border-radius: 5px; word-break: break-all; display: block; margin: 10px 0;">${magicLink}</code>
          </p>
          <p style="color: #999; font-size: 12px; text-align: center; margin-top: 30px;">
            This link will expire in 1 hour.
          </p>
        </div>
      `
    });

    if (error) {
      console.error('Resend error:', error);
      throw new Error('Failed to send email: ' + error.message);
    }

    console.log('Email sent successfully:', data);

    res.json({ 
      success: true, 
      message: 'Magic link sent to your email!',
      emailId: data.id 
    });

  } catch (error) {
    console.error('Function error:', error);
    res.status(500).json({ 
      error: 'Failed to send magic link: ' + error.message 
    });
  }
});
// ============================================
// OFFERWALL INTEGRATION - NEW CODE BELOW
// ============================================

// This function handles postbacks from AdGate Media, PixelPoint, and other providers
exports.offerwallPostback = functions.https.onRequest(async (req, res) => {
  // Enable CORS
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  try {
    console.log('Postback received:', req.query);

    // Extract parameters (these come from the provider)
    const {
      user_id,      // Your user's ID
      amount,       // Amount earned (in cents or points)
      offer_id,     // Offer/survey ID
      payout,       // Your payout from provider
      currency,     // Currency code
      ip,           // User's IP
      status,       // Completion status
      secret        // Security key to verify authenticity
    } = req.query;

    // SECURITY: Verify the secret key matches your configured secret
    const EXPECTED_SECRET = 'YOUR_SECRET_KEY_HERE'; // ← CHANGE THIS LATER!
    if (secret !== EXPECTED_SECRET) {
      console.error('Invalid secret key');
      res.status(403).send('Invalid secret');
      return;
    }

    // Validate required fields
    if (!user_id || !amount) {
      res.status(400).send('Missing required parameters');
      return;
    }

    // Only credit if status is successful
    if (status && status !== '1' && status !== 'completed') {
      console.log('Offer not completed, status:', status);
      res.status(200).send('OK');
      return;
    }

    const db = admin.firestore();
    const pointsToCredit = parseFloat(amount);

    // Update user's balance
    const userRef = db.collection('users').doc(user_id);
    
    await db.runTransaction(async (transaction) => {
      const userDoc = await transaction.get(userRef);
      
      if (!userDoc.exists) {
        // Create user if doesn't exist
        transaction.set(userRef, {
          email: user_id,
          balance: pointsToCredit,
          totalEarned: pointsToCredit,
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
      } else {
        // Update existing user
        const currentBalance = userDoc.data().balance || 0;
        const currentTotal = userDoc.data().totalEarned || 0;
        
        transaction.update(userRef, {
          balance: currentBalance + pointsToCredit,
          totalEarned: currentTotal + pointsToCredit
        });
      }

      // Record transaction
      const transactionRef = db.collection('transactions').doc();
      transaction.set(transactionRef, {
        userId: user_id,
        type: 'offer_completed',
        amount: pointsToCredit,
        offerId: offer_id || 'unknown',
        provider: req.query.provider || 'adgate',
        status: 'completed',
        ip: ip || req.ip,
        payout: parseFloat(payout || 0),
        currency: currency || 'USD',
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        metadata: req.query
      });
    });

    console.log(`Credited ${pointsToCredit} points to user ${user_id}`);
    
    // Return success (important for provider to mark as processed)
    res.status(200).send('1'); // Most providers expect "1" for success
    
  } catch (error) {
    console.error('Postback processing error:', error);
    res.status(500).send('Error processing postback');
  }
});

// Get user balance
exports.getUserBalance = functions.https.onCall(async (data, context) => {
  // Verify user is authenticated
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }

  const userId = context.auth.uid;
  const db = admin.firestore();

  try {
    const userDoc = await db.collection('users').doc(userId).get();
    
    if (!userDoc.exists) {
      return {
        balance: 0,
        totalEarned: 0
      };
    }

    const userData = userDoc.data();
    return {
      balance: userData.balance || 0,
      totalEarned: userData.totalEarned || 0,
      email: userData.email
    };
  } catch (error) {
    console.error('Error getting balance:', error);
    throw new functions.https.HttpsError('internal', 'Failed to get balance');
  }
});

// Get transaction history
exports.getTransactions = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }

  const userId = context.auth.uid;
  const limit = data.limit || 50;
  const db = admin.firestore();

  try {
    const transactionsSnapshot = await db.collection('transactions')
      .where('userId', '==', userId)
      .orderBy('timestamp', 'desc')
      .limit(limit)
      .get();

    const transactions = [];
    transactionsSnapshot.forEach(doc => {
      transactions.push({
        id: doc.id,
        ...doc.data(),
        timestamp: doc.data().timestamp?.toDate()
      });
    });

    return { transactions };
  } catch (error) {
    console.error('Error getting transactions:', error);
    throw new functions.https.HttpsError('internal', 'Failed to get transactions');
  }
});

// Withdraw/payout request
exports.requestPayout = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }

  const userId = context.auth.uid;
  const { amount, method, details } = data;
  const MINIMUM_PAYOUT = 5.00; // $5 minimum
  const db = admin.firestore();

  try {
    const userRef = db.collection('users').doc(userId);
    
    const result = await db.runTransaction(async (transaction) => {
      const userDoc = await transaction.get(userRef);
      
      if (!userDoc.exists) {
        throw new Error('User not found');
      }

      const currentBalance = userDoc.data().balance || 0;

      if (amount < MINIMUM_PAYOUT) {
        throw new Error(`Minimum payout is $${MINIMUM_PAYOUT}`);
      }

      if (currentBalance < amount) {
        throw new Error('Insufficient balance');
      }

      // Deduct from balance
      transaction.update(userRef, {
        balance: currentBalance - amount,
        pendingPayout: (userDoc.data().pendingPayout || 0) + amount
      });

      // Create payout request
      const payoutRef = db.collection('payouts').doc();
      transaction.set(payoutRef, {
        userId,
        amount,
        method,
        details,
        status: 'pending',
        requestedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return { payoutId: payoutRef.id };
    });

    return result;
  } catch (error) {
    console.error('Payout error:', error);
    throw new functions.https.HttpsError('internal', error.message);
  }
});

// ===============================================
// OFFERWALL POSTBACK HANDLER FOR CPX RESEARCH
// ===============================================
exports.offerwallPostback = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  try {
    console.log('Postback received:', req.query);

    // Extract CPX Research parameters
    const {
      user_id,
      trans_id,
      currency_amount,
      reward_amount,
      survey_id,
      status
    } = req.query;

    // Validate required fields
    if (!user_id || !reward_amount) {
      res.status(400).send('Missing required parameters');
      return;
    }

    const db = admin.firestore();
    const pointsToCredit = parseFloat(reward_amount);

    // Update user's balance in Firestore
    const userRef = db.collection('users').doc(user_id);
    
    await db.runTransaction(async (transaction) => {
      const userDoc = await transaction.get(userRef);
      
      if (!userDoc.exists) {
        // Create user if doesn't exist
        transaction.set(userRef, {
          userId: user_id,
          balance: pointsToCredit,
          totalEarned: pointsToCredit,
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
      } else {
        // Update existing user
        const currentBalance = userDoc.data().balance || 0;
        const currentTotal = userDoc.data().totalEarned || 0;
        
        transaction.update(userRef, {
          balance: currentBalance + pointsToCredit,
          totalEarned: currentTotal + pointsToCredit
        });
      }

      // Record transaction in transactions collection
      const transactionRef = db.collection('transactions').doc();
      transaction.set(transactionRef, {
        userId: user_id,
        type: 'cpx_survey_completed',
        amount: pointsToCredit,
        surveyId: survey_id || 'unknown',
        transactionId: trans_id || 'unknown',
        provider: 'cpx_research',
        status: status || 'completed',
        currencyAmount: parseFloat(currency_amount || 0),
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        metadata: req.query
      });
    });

    console.log(`CPX Research: Credited ${pointsToCredit} points to user ${user_id}`);
    
    // Return success response
    res.status(200).send('1');
    
  } catch (error) {
    console.error('CPX Research postback error:', error);
    res.status(500).send('Error processing postback');
  }
});
