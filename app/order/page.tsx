import type {Metadata} from 'next';
import {OrderForm} from '@/components/cakery/order-form';
import {FAQs} from '@/components/cakery/faq';
export const metadata:Metadata={title:'Order a Bespoke Cake in Leeds',description:'Send your bespoke cake enquiry to Aryana Cakery in Leeds. Share your date, inspiration and requirements. Please enquire at least seven days in advance.',alternates:{canonical:'/order'}};
export default function OrderPage(){return <main id="main"><OrderForm standalone/><FAQs/></main>}
