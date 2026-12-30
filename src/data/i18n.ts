import type { AppLanguage } from '../types/prodialer';

export interface Translations {
  tabs: {
    dialer: string;
    contacts: string;
    history: string;
    sip: string;
    settings: string;
    sms: string;
    blueprint: string;
  };
  common: {
    search: string;
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    add: string;
    close: string;
    call: string;
    message: string;
    all: string;
    favorites: string;
    simulateIncoming: string;
    reset: string;
  };
  dialer: {
    title: string;
    subtitle: string;
    placeholder: string;
    selectAccount: string;
    matchingContacts: string;
    speedDial: string;
    noMatches: string;
    callNow: string;
    clearHint: string;
  };
  contacts: {
    title: string;
    addContact: string;
    editContact: string;
    syncDevice: string;
    allContacts: string;
    noContacts: string;
    callWith: string;
  };
  history: {
    title: string;
    clearAll: string;
    incoming: string;
    outgoing: string;
    missed: string;
    rejected: string;
    noHistory: string;
    duration: string;
  };
  sip: {
    title: string;
    accountsTab: string;
    routingTab: string;
    addAccount: string;
    register: string;
    unregister: string;
    reconnect: string;
    testFailover: string;
  };
  sms: {
    title: string;
    newMessage: string;
    typeMessage: string;
    send: string;
    simulateReply: string;
    noThreads: string;
  };
  settings: {
    title: string;
    calling: string;
    sipEngine: string;
    audioNotifications: string;
    appearance: string;
    securityPrivacy: string;
    backupRestore: string;
    about: string;
    darkMode: string;
    lightMode: string;
    language: string;
    exportBackup: string;
    importBackup: string;
  };
  blueprint: {
    title: string;
    roadmap: string;
    files: string;
    copyCode: string;
    copied: string;
  };
}

export const I18N: Record<AppLanguage, Translations> = {
  en: {
    tabs: {
      dialer: 'Dialer',
      contacts: 'Contacts',
      history: 'History',
      sip: 'SIP',
      settings: 'Settings',
      sms: 'Messages',
      blueprint: 'Android Code',
    },
    common: {
      search: 'Search',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      add: 'Add',
      close: 'Close',
      call: 'Call',
      message: 'Message',
      all: 'All',
      favorites: 'Favorites',
      simulateIncoming: 'Incoming Call',
      reset: 'Reset',
    },
    dialer: {
      title: 'Dialer',
      subtitle: 'Dual SIM & Multi-SIP Calling',
      placeholder: 'Enter number or search',
      selectAccount: 'Calling Account',
      matchingContacts: 'Matching Contacts',
      speedDial: 'Favorites',
      noMatches: 'No matching contacts',
      callNow: 'Call',
      clearHint: 'Hold backspace to clear',
    },
    contacts: {
      title: 'Contacts',
      addContact: 'Add Contact',
      editContact: 'Edit Contact',
      syncDevice: 'Sync Contacts',
      allContacts: 'All Contacts',
      noContacts: 'No contacts found',
      callWith: 'Call via',
    },
    history: {
      title: 'Call History',
      clearAll: 'Clear All',
      incoming: 'Incoming',
      outgoing: 'Outgoing',
      missed: 'Missed',
      rejected: 'Rejected',
      noHistory: 'No call records match this filter',
      duration: 'Duration',
    },
    sip: {
      title: 'SIP Accounts',
      accountsTab: 'Accounts',
      routingTab: 'Routing & Failover',
      addAccount: 'Add SIP Account',
      register: 'Register',
      unregister: 'Unregister',
      reconnect: 'Reconnect',
      testFailover: 'Simulate Primary Failure',
    },
    sms: {
      title: 'Messages',
      newMessage: 'New Message',
      typeMessage: 'Write a message...',
      send: 'Send',
      simulateReply: 'Simulate Reply',
      noThreads: 'No conversations yet',
    },
    settings: {
      title: 'Settings',
      calling: 'Calling Defaults',
      sipEngine: 'SIP Engine & Registration',
      audioNotifications: 'Audio & Notifications',
      appearance: 'Appearance & Language',
      securityPrivacy: 'Security & Privacy',
      backupRestore: 'Backup & Restore',
      about: 'About ProDialer',
      darkMode: 'Dark',
      lightMode: 'Light',
      language: 'Language',
      exportBackup: 'Export Backup',
      importBackup: 'Restore Backup',
    },
    blueprint: {
      title: 'Android Project Blueprint',
      roadmap: 'Development Roadmap',
      files: 'Source Files',
      copyCode: 'Copy File',
      copied: 'Copied',
    },
  },
  bn: {
    tabs: {
      dialer: 'ডায়ালার',
      contacts: 'কন্টাক্টস',
      history: 'হিস্টোরি',
      sip: 'SIP',
      settings: 'সেটিংস',
      sms: 'মেসেজ',
      blueprint: 'অ্যান্ড্রয়েড কোড',
    },
    common: {
      search: 'খুঁজুন',
      save: 'সংরক্ষণ',
      cancel: 'বাতিল',
      delete: 'মুছুন',
      edit: 'সম্পাদনা',
      add: 'যোগ করুন',
      close: 'বন্ধ',
      call: 'কল',
      message: 'SMS',
      all: 'সব',
      favorites: 'পছন্দের',
      simulateIncoming: 'ইনকামিং কল',
      reset: 'রিসেট',
    },
    dialer: {
      title: 'ডায়ালার',
      subtitle: 'ডুয়াল সিম ও মাল্টি-SIP কলিং',
      placeholder: 'নম্বর লিখুন বা খুঁজুন',
      selectAccount: 'কলিং অ্যাকাউন্ট',
      matchingContacts: 'মিল পাওয়া কন্টাক্টস',
      speedDial: 'পছন্দের কন্টাক্টস',
      noMatches: 'কোনো কন্টাক্ট পাওয়া যায়নি',
      callNow: 'কল করুন',
      clearHint: 'পুরোটা মুছতে ধরে রাখুন',
    },
    contacts: {
      title: 'কন্টাক্টস',
      addContact: 'নতুন কন্টাক্ট',
      editContact: 'কন্টাক্ট সম্পাদনা',
      syncDevice: 'সিঙ্ক করুন',
      allContacts: 'সব কন্টাক্টস',
      noContacts: 'কোনো কন্টাক্ট পাওয়া যায়নি',
      callWith: 'কল মাধ্যম',
    },
    history: {
      title: 'কল হিস্টোরি',
      clearAll: 'সব মুছুন',
      incoming: 'ইনকামিং',
      outgoing: 'আউটগোয়িং',
      missed: 'মিসড',
      rejected: 'রিজেক্টেড',
      noHistory: 'এই ফিল্টারে কোনো কল রেকর্ড নেই',
      duration: 'সময়কাল',
    },
    sip: {
      title: 'SIP অ্যাকাউন্টসমূহ',
      accountsTab: 'অ্যাকাউন্ট',
      routingTab: 'রাউটিং ও ফেইলওভার',
      addAccount: 'নতুন SIP যুক্ত করুন',
      register: 'রেজিস্টার',
      unregister: 'আনরেজিস্টার',
      reconnect: 'রিকারেন্ট',
      testFailover: 'ফেইলওভার পরীক্ষা',
    },
    sms: {
      title: 'মেসেজসমূহ',
      newMessage: 'নতুন মেসেজ',
      typeMessage: 'মেসেজ লিখুন...',
      send: 'পাঠান',
      simulateReply: 'রিপ্লাই সিমুলেট',
      noThreads: 'কোনো কথোপকথন নেই',
    },
    settings: {
      title: 'সেটিংস',
      calling: 'ডিফল্ট কলিং সেটিংস',
      sipEngine: 'SIP ইঞ্জিন ও রেজিস্ট্রেশন',
      audioNotifications: 'অডিও ও নোটিফিকেশন',
      appearance: 'থিম ও ভাষা',
      securityPrivacy: 'সিকিউরিটি ও প্রাইভেসি',
      backupRestore: 'ব্যাকআপ ও রিস্টোর',
      about: 'ProDialer সম্পর্কে',
      darkMode: 'ডার্ক',
      lightMode: 'লাইট',
      language: 'ভাষা',
      exportBackup: 'ব্যাকআপ ডাউনলোড',
      importBackup: 'রিস্টোর করুন',
    },
    blueprint: {
      title: 'অ্যান্ড্রয়েড প্রজেক্ট ব্লুপ্রিন্ট',
      roadmap: 'ডেভেলপমেন্ট রোডম্যাপ',
      files: 'সোর্স ফাইলসমূহ',
      copyCode: 'কপি করুন',
      copied: 'কপি হয়েছে',
    },
  },
};
