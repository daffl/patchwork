import "react";
import "solid-js";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "patchwork-provider": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement>,
        HTMLElement
      > & {
        name: string;
        class?: string;
      };
    }
  }
}

declare module "solid-js" {
  namespace JSX {
    interface IntrinsicElements {
      "patchwork-provider": HTMLAttributes<HTMLElement> & {
        name: string;
      };
    }
  }
}

// react also likes to pollute the global scope
declare namespace JSX {
  interface IntrinsicElements {
    "patchwork-provider": React.DetailedHTMLProps<
      React.HTMLAttributes<HTMLElement>,
      HTMLElement
    > & {
      name: string;
      class?: string;
    };
  }
}
