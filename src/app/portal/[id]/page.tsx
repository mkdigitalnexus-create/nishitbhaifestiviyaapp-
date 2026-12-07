import { Suspense } from "react";
import { CustomerPortalClient } from "@/components/portal/CustomerPortalClient";

async function PortalLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CustomerPortalClient clientId={id} />;
}

export default function CustomerPortalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
          Loading customer portal...
        </div>
      }
    >
      <PortalLoader params={params} />
    </Suspense>
  );
}
