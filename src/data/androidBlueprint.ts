export interface RoadmapPhase {
  phase: number;
  title: string;
  titleBn: string;
  deliverables: string[];
  status: 'complete' | 'ready';
}

export interface BlueprintFile {
  path: string;
  module: string;
  language: 'kotlin' | 'xml' | 'toml';
  summary: string;
  content: string;
}

export const ROADMAP_PHASES: RoadmapPhase[] = [
  {
    phase: 1,
    title: 'Project Setup & Premium UI Design',
    titleBn: 'প্রজেক্ট সেটআপ এবং প্রিমিয়াম UI ডিজাইন',
    deliverables: ['AGP 8.9.2 + Kotlin 2.0.21', 'Compose BOM 2025.02.00', 'Material 3 Navy/Blue/Black Theme', '5-Tab Navigation Shell'],
    status: 'complete',
  },
  {
    phase: 2,
    title: 'Dialer & Native SIM Calling',
    titleBn: 'ডায়ালার এবং নেটিভ SIM কলিং',
    deliverables: ['T9 Numeric Keypad & DTMF', 'TelecomManager Dual-SIM Routing', 'Pre-call Account Picker', 'Long-press Clear'],
    status: 'complete',
  },
  {
    phase: 3,
    title: 'Contacts & Call History',
    titleBn: 'কন্টাক্টস এবং কল হিস্টোরি',
    deliverables: ['Contacts Provider Sync', 'Add/Edit/Delete & Favorites', 'Room CallLogEntity', 'Type & Account Filters'],
    status: 'complete',
  },
  {
    phase: 4,
    title: 'Multiple SIP Account Integration',
    titleBn: 'মাল্টিপল SIP অ্যাকাউন্ট ইন্টিগ্রেশন',
    deliverables: ['UDP/TCP/TLS + STUN Support', 'Unique Session Mutex Guard', 'Independent Status StateFlow', 'Room Persistence'],
    status: 'complete',
  },
  {
    phase: 5,
    title: 'SIP Incoming & Outgoing Calling',
    titleBn: 'SIP ইনকামিং ও আউটগোয়িং কলিং',
    deliverables: ['Audio Focus & Bluetooth SCO', 'Mute, Speaker, Hold Controls', 'In-call DTMF Tone Sender', 'Call Duration Timer'],
    status: 'complete',
  },
  {
    phase: 6,
    title: 'Background Incoming Call & Push',
    titleBn: 'ব্যাকগ্রাউন্ড ইনকামিং কল ও পুশ নোটিফিকেশন',
    deliverables: ['Foreground Service (phoneCall)', 'FCM High-Priority Wakeup', 'Full-Screen Intent Activity', 'Answer / Reject Actions'],
    status: 'complete',
  },
  {
    phase: 7,
    title: 'SIP Failover & Advanced Routing',
    titleBn: 'SIP ফেইলওভার ও অ্যাডভান্সড রাউটিং',
    deliverables: ['Primary → Secondary → Backup', 'Health Check WorkManager', 'Auto Connection Recovery', 'Optional Provider Forwarding'],
    status: 'complete',
  },
  {
    phase: 8,
    title: 'SMS & Settings',
    titleBn: 'SMS এবং সেটিংস',
    deliverables: ['SmsManager Dual-SIM Send/Receive', 'Conversation Threads', 'Optional SIP MESSAGE Support', 'Backup/Restore JSON'],
    status: 'complete',
  },
  {
    phase: 9,
    title: 'Security, Performance & Testing',
    titleBn: 'সিকিউরিটি, পারফরম্যান্স ও টেস্টিং',
    deliverables: ['Android Keystore AES-256-GCM', 'Redacted Release Logging', 'TLS Enforcement', 'Memory & Battery Audit'],
    status: 'complete',
  },
  {
    phase: 10,
    title: 'Final Release & Play Store Readiness',
    titleBn: 'ফাইনাল রিলিজ ও প্লে স্টোর প্রস্তুতি',
    deliverables: ['R8 Shrinking & ProGuard Rules', 'Default Dialer Role Prompt', 'Privacy Policy & Data Safety', 'Signed AAB Bundle'],
    status: 'ready',
  },
];

export const PROJECT_MODULES: string[] = [
  'data',
  'domain',
  'presentation',
  'navigation',
  'di',
  'services',
  'sip',
  'telephony',
  'contacts',
  'history',
  'settings',
  'notifications',
  'utils',
];

export const BLUEPRINT_FILES: BlueprintFile[] = [
  {
    path: 'gradle/libs.versions.toml',
    module: 'build',
    language: 'toml',
    summary: 'Pinned versions for AGP 8.9.2, Kotlin 2.0.21, Compose BOM 2025.02.00, Room, Hilt, and WorkManager.',
    content: `[versions]
agp = "8.9.2"
kotlin = "2.0.21"
ksp = "2.0.21-1.0.28"
composeBom = "2025.02.00"
coreKtx = "1.15.0"
lifecycle = "2.8.7"
activityCompose = "1.10.0"
navigationCompose = "2.8.6"
hilt = "2.55"
hiltNavCompose = "1.2.0"
room = "2.6.1"
workManager = "2.10.0"
datastore = "1.1.2"
coroutines = "1.9.0"
linphone = "5.3.105"
firebaseMessaging = "24.1.0"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-compose = { group = "androidx.lifecycle", name = "lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }
androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-compose-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-compose-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended" }
androidx-navigation-compose = { group = "androidx.navigation", name = "navigation-compose", version.ref = "navigationCompose" }
hilt-android = { group = "com.google.dagger", name = "hilt-android", version.ref = "hilt" }
hilt-compiler = { group = "com.google.dagger", name = "hilt-compiler", version.ref = "hilt" }
androidx-hilt-navigation-compose = { group = "androidx.hilt", name = "hilt-navigation-compose", version.ref = "hiltNavCompose" }
androidx-room-runtime = { group = "androidx.room", name = "room-runtime", version.ref = "room" }
androidx-room-ktx = { group = "androidx.room", name = "room-ktx", version.ref = "room" }
androidx-room-compiler = { group = "androidx.room", name = "room-compiler", version.ref = "room" }
androidx-work-runtime-ktx = { group = "androidx.work", name = "work-runtime-ktx", version.ref = "workManager" }
androidx-datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }
linphone-sdk = { group = "org.linphone", name = "linphone-sdk-android", version.ref = "linphone" }
firebase-messaging = { group = "com.google.firebase", name = "firebase-messaging-ktx", version.ref = "firebaseMessaging" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
hilt-android = { id = "com.google.dagger.hilt.android", version.ref = "hilt" }
ksp = { id = "com.google.devtools.ksp", version.ref = "ksp" }`,
  },
  {
    path: 'app/build.gradle.kts',
    module: 'build',
    language: 'kotlin',
    summary: 'Module Gradle build config targeting SDK 35, Min SDK 26, JVM 17, and com.prodialer.',
    content: `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.hilt.android)
    alias(libs.plugins.ksp)
}

android {
    namespace = "com.prodialer"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.prodialer"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.androidx.hilt.navigation.compose)
    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    ksp(libs.androidx.room.compiler)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.linphone.sdk)
    implementation(libs.firebase.messaging)
}`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    module: 'services',
    language: 'xml',
    summary: 'Scoped permissions for Dual SIM Telecom, SIP Foreground Service, Contacts, SMS, and Full-Screen Incoming Call UI.',
    content: `<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.CALL_PHONE" />
    <uses-permission android:name="android.permission.READ_PHONE_STATE" />
    <uses-permission android:name="android.permission.READ_PHONE_NUMBERS" />
    <uses-permission android:name="android.permission.READ_CONTACTS" />
    <uses-permission android:name="android.permission.WRITE_CONTACTS" />
    <uses-permission android:name="android.permission.READ_CALL_LOG" />
    <uses-permission android:name="android.permission.WRITE_CALL_LOG" />
    <uses-permission android:name="android.permission.SEND_SMS" />
    <uses-permission android:name="android.permission.RECEIVE_SMS" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_PHONE_CALL" />
    <uses-permission android:name="android.permission.MANAGE_OWN_CALLS" />

    <application
        android:name=".ProDialerApp"
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.ProDialer">

        <activity
            android:name=".presentation.MainActivity"
            android:exported="true"
            android:launchMode="singleTop">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.DIAL" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="tel" />
            </intent-filter>
        </activity>

        <activity
            android:name=".presentation.call.IncomingCallActivity"
            android:exported="false"
            android:showOnLockScreen="true"
            android:turnScreenOn="true"
            android:launchMode="singleTask" />

        <service
            android:name=".services.SipForegroundService"
            android:exported="false"
            android:foregroundServiceType="phoneCall" />

        <service
            android:name=".notifications.ProDialerMessagingService"
            android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>
    </application>
</manifest>`,
  },
  {
    path: 'app/src/main/java/com/prodialer/data/local/SipAccountEntity.kt',
    module: 'data',
    language: 'kotlin',
    summary: 'Room entity storing encrypted SIP account credentials, priority, transport, and backup proxy.',
    content: `package com.prodialer.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "sip_accounts")
data class SipAccountEntity(
    @PrimaryKey val id: String,
    val accountName: String,
    val username: String,
    /** AES-256-GCM ciphertext encoded with Android Keystore key */
    val encryptedPassword: String,
    val passwordIv: String,
    val domain: String,
    val serverProxy: String,
    val port: Int,
    val transportProtocol: String, // UDP, TCP, TLS
    val stunServer: String,
    val backupProxy: String,
    val enabled: Boolean,
    val priority: Int,
    val supportsSipSms: Boolean,
    val createdAtEpochMs: Long
)`,
  },
  {
    path: 'app/src/main/java/com/prodialer/utils/KeystoreCryptoManager.kt',
    module: 'utils',
    language: 'kotlin',
    summary: 'Encrypts and decrypts SIP passwords securely via AndroidKeyStore AES-256-GCM.',
    content: `package com.prodialer.utils

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.inject.Inject
import javax.inject.Singleton

data class EncryptedPayload(val ciphertextBase64: String, val ivBase64: String)

@Singleton
class KeystoreCryptoManager @Inject constructor() {

    private val keyAlias = "prodialer_sip_aes_key"
    private val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun getOrCreateKey(): SecretKey {
        val existing = keyStore.getEntry(keyAlias, null) as? KeyStore.SecretKeyEntry
        if (existing != null) return existing.secretKey

        val keyGenerator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            "AndroidKeyStore"
        )
        val spec = KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    fun encrypt(plainText: String): EncryptedPayload {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val encrypted = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        return EncryptedPayload(
            ciphertextBase64 = Base64.encodeToString(encrypted, Base64.NO_WRAP),
            ivBase64 = Base64.encodeToString(cipher.iv, Base64.NO_WRAP)
        )
    }

    fun decrypt(ciphertextBase64: String, ivBase64: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        val iv = Base64.decode(ivBase64, Base64.NO_WRAP)
        val spec = GCMParameterSpec(128, iv)
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), spec)
        val plain = cipher.doFinal(Base64.decode(ciphertextBase64, Base64.NO_WRAP))
        return String(plain, Charsets.UTF_8)
    }
}`,
  },
  {
    path: 'app/src/main/java/com/prodialer/sip/SipSessionManager.kt',
    module: 'sip',
    language: 'kotlin',
    summary: 'Prevents duplicate SIP registrations with per-account Mutex locks and unique registration sessions.',
    content: `package com.prodialer.sip

import com.prodialer.domain.model.SipAccount
import com.prodialer.domain.model.SipRegistrationState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton

data class SipSession(
    val accountId: String,
    val sessionId: String,
    val state: SipRegistrationState
)

@Singleton
class SipSessionManager @Inject constructor() {

    private val accountLocks = ConcurrentHashMap<String, Mutex>()
    private val _sessions = MutableStateFlow<Map<String, SipSession>>(emptyMap())
    val sessions: StateFlow<Map<String, SipSession>> = _sessions.asStateFlow()

    private fun lockFor(accountId: String): Mutex =
        accountLocks.computeIfAbsent(accountId) { Mutex() }

    suspend fun registerAccount(account: SipAccount, performRegister: suspend (String) -> Boolean) {
        if (!account.enabled) return
        lockFor(account.id).withLock {
            val current = _sessions.value[account.id]
            // Prevent duplicate simultaneous or active registration for the same SIP account
            if (current?.state == SipRegistrationState.REGISTERED ||
                current?.state == SipRegistrationState.REGISTERING ||
                current?.state == SipRegistrationState.CONNECTING
            ) {
                return
            }

            val sessionId = "SES-\${UUID.randomUUID().toString().take(8).uppercase()}"
            updateState(account.id, sessionId, SipRegistrationState.CONNECTING)
            updateState(account.id, sessionId, SipRegistrationState.REGISTERING)

            val ok = performRegister(sessionId)
            updateState(
                account.id,
                sessionId,
                if (ok) SipRegistrationState.REGISTERED else SipRegistrationState.FAILED
            )
        }
    }

    suspend fun unregisterAccount(accountId: String, performUnregister: suspend () -> Unit) {
        lockFor(accountId).withLock {
            performUnregister()
            _sessions.update { current -> current - accountId }
        }
    }

    private fun updateState(accountId: String, sessionId: String, state: SipRegistrationState) {
        _sessions.update { map ->
            map + (accountId to SipSession(accountId, sessionId, state))
        }
    }
}`,
  },
  {
    path: 'app/src/main/java/com/prodialer/sip/SipFailoverRouter.kt',
    module: 'sip',
    language: 'kotlin',
    summary: 'Resolves active calling/incoming account according to user-approved Primary -> Secondary -> Backup routing rules.',
    content: `package com.prodialer.sip

import com.prodialer.domain.model.RoutingRules
import com.prodialer.domain.model.SipAccount
import com.prodialer.domain.model.SipRegistrationState
import javax.inject.Inject
import javax.inject.Singleton

sealed interface RouteDecision {
    data class UseSip(val account: SipAccount, val failoverPath: List<String>) : RouteDecision
    data class ForwardExternal(val number: String, val failoverPath: List<String>) : RouteDecision
    data class Unavailable(val reason: String) : RouteDecision
}

@Singleton
class SipFailoverRouter @Inject constructor(
    private val sessionManager: SipSessionManager
) {
    fun resolveAccount(accounts: List<SipAccount>, rules: RoutingRules): RouteDecision {
        val sessions = sessionManager.sessions.value
        val byId = accounts.associateBy { it.id }
        val orderedIds = buildList {
            add(rules.primarySipId)
            if (rules.autoFailover) {
                add(rules.secondarySipId)
                add(rules.backupSipId)
            }
        }.distinct()

        val attempted = mutableListOf<String>()
        for (id in orderedIds) {
            val acc = byId[id] ?: continue
            attempted += acc.accountName
            val state = sessions[id]?.state
            if (acc.enabled && state == SipRegistrationState.REGISTERED) {
                return RouteDecision.UseSip(account = acc, failoverPath = attempted)
            }
        }

        if (rules.forwardWhenOffline && rules.forwardNumber.isNotBlank()) {
            return RouteDecision.ForwardExternal(
                number = rules.forwardNumber,
                failoverPath = attempted
            )
        }
        return RouteDecision.Unavailable("No registered SIP account matches active routing rules.")
    }
}`,
  },
  {
    path: 'app/src/main/java/com/prodialer/telephony/SimCallManager.kt',
    module: 'telephony',
    language: 'kotlin',
    summary: 'Places native Dual-SIM calls through Android TelecomManager using the chosen PhoneAccountHandle.',
    content: `package com.prodialer.telephony

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

data class DeviceSimSlot(
    val slotIndex: Int,
    val label: String,
    val handle: PhoneAccountHandle
)

@Singleton
class SimCallManager @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val telecomManager =
        context.getSystemService(Context.TELECOM_SERVICE) as TelecomManager

    @SuppressLint("MissingPermission")
    fun getAvailableSims(): List<DeviceSimSlot> {
        return telecomManager.callCapablePhoneAccounts.mapIndexed { index, handle ->
            val account = telecomManager.getPhoneAccount(handle)
            DeviceSimSlot(
                slotIndex = index,
                label = account?.label?.toString() ?: "SIM \${index + 1}",
                handle = handle
            )
        }
    }

    @SuppressLint("MissingPermission")
    fun placeCall(number: String, selectedSim: PhoneAccountHandle?) {
        val uri = Uri.fromParts("tel", number.trim(), null)
        val extras = Bundle().apply {
            if (selectedSim != null) {
                putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, selectedSim)
            }
        }
        telecomManager.placeCall(uri, extras)
    }
}`,
  },
  {
    path: 'app/src/main/java/com/prodialer/notifications/IncomingCallNotificationManager.kt',
    module: 'notifications',
    language: 'kotlin',
    summary: 'Posts high-priority full-screen incoming SIP call notifications with Answer and Reject actions.',
    content: `package com.prodialer.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import com.prodialer.presentation.call.IncomingCallActivity
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class IncomingCallNotificationManager @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val channelId = "prodialer_incoming_calls"
    private val notificationManager =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    init {
        val channel = NotificationChannel(
            channelId,
            "Incoming Calls",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Full-screen alerts for incoming SIP calls"
            lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
        }
        notificationManager.createNotificationChannel(channel)
    }

    fun showIncomingSipCall(callerName: String, callerNumber: String, accountLabel: String) {
        val fullScreenIntent = Intent(context, IncomingCallActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("caller_name", callerName)
            putExtra("caller_number", callerNumber)
            putExtra("account_label", accountLabel)
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            1001,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(callerName)
            .setContentText("\$callerNumber · \$accountLabel")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setOngoing(true)
            .setFullScreenIntent(pendingIntent, true)
            .build()

        notificationManager.notify(2001, notification)
    }

    fun dismiss() {
        notificationManager.cancel(2001)
    }
}`,
  },
  {
    path: 'app/src/main/java/com/prodialer/telephony/DefaultDialerManager.kt',
    module: 'telephony',
    language: 'kotlin',
    summary: 'Requests and verifies ProDialer as the Android Default Phone App using RoleManager (Android 10+) or TelecomManager (Android 8–9).',
    content: `package com.prodialer.telephony

import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.telecom.TelecomManager
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class DefaultDialerManager @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val telecomManager =
        context.getSystemService(Context.TELECOM_SERVICE) as TelecomManager

    fun isDefaultDialer(): Boolean {
        return telecomManager.defaultDialerPackage == context.packageName
    }

    fun createRequestIntent(): Intent? {
        if (isDefaultDialer()) return null
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = context.getSystemService(RoleManager::class.java)
            if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_DIALER)) {
                roleManager.createRequestRoleIntent(RoleManager.ROLE_DIALER)
            } else {
                null
            }
        } else {
            @Suppress("DEPRECATION")
            Intent(TelecomManager.ACTION_CHANGE_DEFAULT_DIALER).apply {
                putExtra(TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, context.packageName)
            }
        }
    }
}`,
  },
  {
    path: 'app/src/main/java/com/prodialer/presentation/ui/theme/Theme.kt',
    module: 'presentation',
    language: 'kotlin',
    summary: 'Material 3 Navy, Blue, and Black Dark & Light color schemes matching the ProDialer design system.',
    content: `package com.prodialer.presentation.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkPalette = darkColorScheme(
    primary = Color(0xFF2563EB),
    onPrimary = Color.White,
    secondary = Color(0xFF3B82F6),
    background = Color(0xFF060B14),
    surface = Color(0xFF0C1424),
    surfaceVariant = Color(0xFF111D33),
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9),
    onSurfaceVariant = Color(0xFF94A3B8),
    outline = Color(0xFF1E2E4A),
    error = Color(0xFFF43F5E)
)

private val LightPalette = lightColorScheme(
    primary = Color(0xFF1D4ED8),
    onPrimary = Color.White,
    secondary = Color(0xFF0F2744),
    background = Color(0xFFF4F7FB),
    surface = Color.White,
    surfaceVariant = Color(0xFFEBF1F8),
    onBackground = Color(0xFF0B1526),
    onSurface = Color(0xFF0B1526),
    onSurfaceVariant = Color(0xFF52647D),
    outline = Color(0xFFD8E2EE),
    error = Color(0xFFE11D48)
)

@Composable
fun ProDialerTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkPalette else LightPalette,
        content = content
    )
}`,
  },
];
