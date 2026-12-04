// Sample help-center articles for a loyalty-card CRM, written for this repo.
// Shared by every café (companyId = null), so any tenant may see them.
// Each entry is already one "chunk": split by meaning (one FAQ, one feature, one list), not by character count.
export type HelpDoc = { id: string; page: string; heading: string; text: string };

export const HELP_DOCS: HelpDoc[] = [
  // Getting started
  { id: 'GettingStarted/step1', page: 'Getting Started', heading: 'Company profile', text: 'Start by filling in your company name, logo, address and contact details. They appear on every customer pass.' },
  { id: 'GettingStarted/step3', page: 'Getting Started', heading: 'Branches', text: 'Create one branch per location. Every branch gets its own QR code that customers scan to join and add your pass. How many branches you can create depends on your plan.' },
  { id: 'GettingStarted/step4', page: 'Getting Started', heading: 'Team members', text: 'Invite your team and give each person a role: Owner, General Manager, Manager or Staff. Roles decide what each person can see and change.' },

  // Customers
  { id: 'CustomerManagement/feature1', page: 'Customers', heading: 'Fast Lookup', text: 'At the counter, use Fast Lookup: type the customer code or scan their QR code to open the customer in seconds. A lookup also records a check-in.' },
  { id: 'CustomerManagement/feature2', page: 'Customers', heading: 'Customer profile', text: 'A customer profile shows contact details, current stamps per stamp type, check-ins, rewards received and recent transactions.' },
  { id: 'CustomerManagement/birthday', page: 'Customers', heading: 'Birthdays', text: 'On a customer\'s birthday, a birthday badge appears on their profile, so staff can offer a small treat at the counter.' },

  // Stamps & rewards
  { id: 'StampsRewards/config1', page: 'Stamps & Rewards', heading: 'Stamp types', text: 'You can run one or two stamp types, for example "Coffee" and "Lunch". Each type has its own name, icons and number of stamps needed.' },
  { id: 'StampsRewards/important', page: 'Stamps & Rewards', heading: 'Giving a reward', text: 'Giving a reward resets that customer\'s stamps to zero and records the reward. Only give it when the card is really complete.' },
  { id: 'StampsRewards/list_practice', page: 'Stamps & Rewards', heading: 'Best practices', text: '- Keep cards short: 5 to 10 stamps keeps customers motivated\n- Use icons customers recognise at a glance\n- Give rewards right away when a card is complete\n- Different stamp types can have different rewards' },

  // Notifications
  { id: 'Notifications/list_step', page: 'Notifications', heading: 'Sending a message', text: '- Open Notifications\n- Pick all customers or one customer\n- Write your message (up to 200 characters)\n- Press Send' },
  { id: 'Notifications/automated', page: 'Notifications', heading: 'Automations', text: 'Automations send messages for you: birthday messages every morning, a welcome when a customer is near a branch, and scheduled messages (weekly or monthly).' },
  { id: 'Notifications/limit1', page: 'Notifications', heading: 'Monthly limit', text: 'Each plan includes a number of notifications per month. Your current usage and the reset date are on the Dashboard.' },

  // Pass design
  { id: 'PassDesign/element1', page: 'Pass Design', heading: 'Colors', text: 'Pick a background and a text color that match your brand. Make sure the contrast is high enough to read outside.' },
  { id: 'PassDesign/element2', page: 'Pass Design', heading: 'Logo', text: 'Upload your logo as an image of at most 3 MB. Wide, horizontal logos look best on a wallet pass.' },
  { id: 'PassDesign/stampLimit', page: 'Pass Design', heading: 'Stamp limits', text: 'With one stamp type a card can have up to 14 stamps. With two stamp types, each can have up to 7.' },
  { id: 'PassDesign/walletSupport', page: 'Pass Design', heading: 'Apple and Google Wallet', text: 'Passes work on iPhone (Apple Wallet) and Android (Google Wallet). Customers add them by scanning a QR code or opening a link.' },
  { id: 'PassDesign/important', page: 'Pass Design', heading: 'When design changes appear', text: 'Design changes are not instant. Each pass picks up the new design the next time it updates, for example after a check-in, a stamp or a notification.' },

  // FAQ
  { id: 'FAQ/faq1', page: 'FAQ', heading: 'How do I add a customer?', text: 'Q: How do I add a customer? A: Customers add themselves by scanning a branch QR code and saving the pass. You then manage them in the panel.' },
  { id: 'FAQ/faq2', page: 'FAQ', heading: 'Do customers re-add the pass after a redesign?', text: 'Q: Can I change the design after customers added the pass? A: Yes. Nobody needs to re-add it: the new design arrives on each pass with its next update (check-in, stamp or notification).' },
  { id: 'FAQ/faq3', page: 'FAQ', heading: 'What if I reach my notification limit?', text: 'Q: What happens when I reach my notification limit? A: You get a warning at 80% and an alert at 100%. After that, upgrade your plan or wait for the monthly reset.' },
  { id: 'FAQ/faq4', page: 'FAQ', heading: 'How many branches can I have?', text: 'Q: How many branches can I create? A: It depends on the plan: Starter allows 1 branch, Growth allows up to 3, larger plans allow more.' },
  { id: 'FAQ/faq5', page: 'FAQ', heading: 'What can staff do?', text: 'Q: Can staff members manage customers? A: Staff can use Customers and Fast Lookup. Sending notifications, editing the pass design and managing users are for higher roles.' },
  { id: 'FAQ/faq7', page: 'FAQ', heading: 'Soft delete vs hard delete', text: 'Q: What is the difference between soft and hard delete for users? A: Soft delete (the default) deactivates a user and keeps their history. Hard delete removes them permanently. Use it only when you must.' },
];
