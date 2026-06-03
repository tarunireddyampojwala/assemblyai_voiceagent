import clinic from '@/data/clinic.json';

export const CLINIC_TOOLS = [
  {
    type: 'function',
    name: 'get_clinic_info',
    description:
      'Retrieve information about Brooklyn Dental Clinic: hours, services, insurance, location, contact, and patient FAQs.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['hours', 'services', 'insurance', 'location', 'contact', 'new_patient', 'emergency', 'payment', 'parking', 'wait_times', 'x_rays', 'kids', 'general'],
          description: 'The topic the patient is asking about.',
        },
      },
      required: ['category'],
    },
  },
  {
    type: 'function',
    name: 'collect_contact',
    description:
      "Collect the patient's phone number so a staff member can follow up on a question the agent couldn't answer.",
    parameters: {
      type: 'object',
      properties: {
        phone: { type: 'string', description: "Patient's phone number." },
        reason: { type: 'string', description: 'Brief reason for the callback.' },
      },
      required: ['phone'],
    },
  },
];

export function handleToolCall(
  name: string,
  args: Record<string, string>
): string {
  if (name === 'collect_contact') {
    return `Got it! A member of our team will call you at ${args.phone} shortly. Is there anything else I can help you with?`;
  }

  if (name === 'get_clinic_info') {
    const { hours, insurance, services, address, phone, email, faqs } = clinic;
    switch (args.category) {
      case 'hours':
        return (
          'Our hours are: ' +
          Object.entries(hours)
            .map(([d, t]) => `${d.charAt(0).toUpperCase() + d.slice(1)}: ${t}`)
            .join(', ')
        );
      case 'services':
        return `We offer: ${services.join(', ')}.`;
      case 'insurance':
        return `We accept: ${insurance.join(', ')}. Please call to verify your specific plan.`;
      case 'location':
      case 'contact':
        return `We're at ${address}. Phone: ${phone}. Email: ${email}.`;
      case 'new_patient':
        return faqs.new_patient;
      case 'emergency':
        return faqs.emergency;
      case 'payment':
        return faqs.payment;
      case 'parking':
        return faqs.parking;
      case 'wait_times':
        return faqs.wait_times;
      case 'x_rays':
        return faqs.x_rays;
      case 'kids':
        return faqs.kids;
      default:
        return `Brooklyn Dental Clinic is located at ${address}. We're open Monday–Saturday. Call us at ${phone} for more info.`;
    }
  }

  return 'Sorry, I could not process that request.';
}
