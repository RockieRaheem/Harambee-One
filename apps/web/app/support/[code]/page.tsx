import SupportCampaign from './SupportCampaign';
import SolanaContribution from '@/components/SolanaContribution';

export default async function SupportCampaignPage({params}:{params:Promise<{code:string}>}) {
  const {code}=await params;
  return <><section id="contribute" className="support-checkout-options"><SolanaContribution code={code}/></section><SupportCampaign code={code}/></>;
}
