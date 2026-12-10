"use client";

type EmptyChatStateProps = {
  children: React.ReactNode;
};

export function EmptyChatState({ children }: EmptyChatStateProps) {
  return (
    <div className="flex-1 overflow-y-auto p-4 -mt-16 animate-fade-in-up">
      <div className="min-h-full flex flex-col items-center justify-center">
        <div className="text-center">
          <div className="inline-block">
            <img
              src="/mevv-icon-light.png"
              alt="Custom Icon"
              className="text-white w-16 h-16 sm:w-24 sm:h-24 rounded-2xl sm:rounded-3xl mb-6 dark:hidden"
            />
            <img
              src="/mevv-icon-dark.png"
              alt="Custom Icon"
              className="hidden text-white w-16 h-16 sm:w-24 sm:h-24 rounded-2xl sm:rounded-3xl mb-6 dark:block"
            />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-700 dark:text-textDark">
            What can I help you with today?
          </h1>
        </div>
        <div className="w-full mt-8">{children}</div>
      </div>
    </div>
  );
}
